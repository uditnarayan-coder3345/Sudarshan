/**
 * ML Model Loader and Inference — TensorFlow.js
 *
 * Loads pre-trained neural network models exported from Python (Keras)
 * and runs real-time predictions in the browser.
 *
 * Models:
 *  - Flood Prediction NN: 10 features → flood probability (AUC-ROC ~0.99)
 *
 * The model was trained on a synthetic Indian weather dataset. See:
 *   ml/datasets/india_flood_data.csv
 *   ml/train_flood_model.py
 */

import * as tf from '@tensorflow/tfjs';

// ─── Model Metadata Types ────────────────────────────────────────────────────

interface ModelMetadata {
    model_name: string;
    version: string;
    architecture: string;
    dataset: string;
    dataset_size: number;
    features: string[];
    scaler: {
        mean: number[];
        std: number[];
        feature_names: string[];
    };
    metrics: {
        accuracy: number;
        precision: number;
        recall: number;
        f1_score: number;
        auc_roc: number;
    };
    description: string;
}

export interface MLPrediction {
    probability: number;
    modelName: string;
    modelInfo: string;
    metrics: ModelMetadata['metrics'];
    features: Record<string, number>;
    // UI-friendly indicators
    isFlood?: boolean;
    elevation?: number;
}

// ─── Model Cache ─────────────────────────────────────────────────────────────

let floodModel: tf.LayersModel | null = null;
let floodMetadata: ModelMetadata | null = null;
let modelsLoadingPromise: Promise<void> | null = null;
let lastLoadError: string | null = null;

// ─── Load Models ─────────────────────────────────────────────────────────────

async function loadMetadata(path: string): Promise<ModelMetadata> {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`Failed to load metadata from ${path}`);
    return res.json();
}

export async function loadMLModels(): Promise<void> {
    if (floodModel && floodMetadata) return;

    if (modelsLoadingPromise) {
        return modelsLoadingPromise;
    }

    modelsLoadingPromise = (async () => {
        try {
            const origin = typeof window !== 'undefined' ? window.location.origin : '';
            const floodPath = `${origin}/ml-models/flood_model/model.json`;
            const floodMetaPath = `${origin}/ml-models/flood_model/metadata.json`;

            console.log('⏳ Loading ML Models (TF.js) from:', { origin });

            const [fModel, fMeta] = await Promise.all([
                tf.loadLayersModel(floodPath).catch(e => {
                    lastLoadError = `Flood Model: ${e.message}`;
                    console.error('❌', lastLoadError);
                    return null;
                }),
                loadMetadata(floodMetaPath).catch(e => {
                    lastLoadError = `Flood Meta: ${e.message}`;
                    console.error('❌', lastLoadError);
                    return null;
                }),
            ]);

            floodModel = fModel;
            floodMetadata = fMeta;

            if (floodModel && floodMetadata) {
                console.log('✅ Flood ML Model & Metadata loaded successfully');
            }
        } catch (error: any) {
            lastLoadError = error.message;
            console.error('❌ ML sequence error:', error);
        } finally {
            modelsLoadingPromise = null;
        }
    })();

    return modelsLoadingPromise;
}

export function getMLLoadError() {
    return lastLoadError;
}

// ─── Feature Normalization ───────────────────────────────────────────────────

function normalizeFeatures(
    features: number[],
    mean: number[],
    std: number[],
): number[] {
    return features.map((val, i) => (val - mean[i]) / (std[i] || 1));
}

// ─── Flood Prediction ────────────────────────────────────────────────────────

export interface FloodPredictionInput {
    rainfall_24h_mm: number;
    rainfall_48h_mm: number;
    rainfall_72h_mm: number;
    max_hourly_rate_mm: number;
    temperature_c: number;
    humidity_pct: number;
    pressure_hpa: number;
    wind_speed_kmh: number;
    is_monsoon: number; // 0 or 1
    is_coastal: number; // 0 or 1
}

export async function predictFlood(
    input: FloodPredictionInput,
    elevation?: number,
): Promise<MLPrediction | null> {
    if (!floodModel || !floodMetadata) {
        await loadMLModels();
    }

    if (!floodModel || !floodMetadata) {
        console.warn('Flood model not available');
        return null;
    }

    // Ensure the TF.js backend is initialised before the first inference.
    await tf.ready();

    const featureOrder = floodMetadata.scaler.feature_names;
    const missing: string[] = [];
    const rawFeatures = featureOrder.map((name, i) => {
        const key = name as keyof FloodPredictionInput;
        const value = input[key];
        if (typeof value !== 'number' || Number.isNaN(value)) {
            // Feed the scaler mean (normalized 0) instead of a raw 0, which would
            // look like an extreme outlier and produce a confidently wrong result.
            missing.push(name);
            return floodMetadata!.scaler.mean[i] ?? 0;
        }
        return value;
    });
    if (missing.length > 0) {
        console.warn(`Flood model missing features, using neutral values: ${missing.join(', ')}`);
    }

    const normalized = normalizeFeatures(
        rawFeatures,
        floodMetadata.scaler.mean,
        floodMetadata.scaler.std,
    );

    // Run inference
    const inputTensor = tf.tensor2d([normalized]);
    const prediction = floodModel.predict(inputTensor) as tf.Tensor;
    const probability = (await prediction.data())[0];

    // Cleanup
    inputTensor.dispose();
    prediction.dispose();

    // Build feature map for display
    const features: Record<string, number> = {};
    featureOrder.forEach((name, i) => {
        features[name] = rawFeatures[i];
    });

    // --- HYBRID LOGIC: IMD Standard Overrides ---
    // Safety floors from observed rainfall must never be scaled back down by
    // elevation modulation, so we track them separately and apply them last.
    let finalProb = probability;
    let safetyFloor = 0;
    let fallbackInfo = "";

    // 10-feature input rainfall is index 0 (rainfall_24h_mm) based on training script
    const rainfall24h = rawFeatures[0];

    if (rainfall24h > 100) {
        // IMD "Heavy Rain" threshold
        safetyFloor = Math.max(safetyFloor, 0.7);
        fallbackInfo += " [Hybrid: IMD Heavy Rain Threshold]";
    }
    if (rainfall24h > 200) {
        // IMD "Extremely Heavy Rain" threshold
        safetyFloor = Math.max(safetyFloor, 0.95);
        fallbackInfo += " [Hybrid: Critical Rainfall Override]";
    }

    // --- ELEVATION MODULATION ---
    if (elevation !== undefined) {
        if (elevation < 10) {
            // Coastal or low-lying basin
            finalProb = Math.min(1.0, finalProb * 1.25);
            fallbackInfo += " [Geo: Low-Elevation Risk]";
        } else if (elevation > 500) {
            // High elevation - lower flood risk from accumulation
            finalProb = finalProb * 0.8;
            fallbackInfo += " [Geo: High-Elevation Modulation]";
        }
    }

    // Apply the safety floor last so extreme rainfall is never under-reported.
    finalProb = Math.min(1.0, Math.max(finalProb, safetyFloor));
    const isFlood = finalProb > 0.65;

    return {
        probability: finalProb,
        modelName: floodMetadata.model_name,
        modelInfo: `${floodMetadata.architecture}${fallbackInfo}`,
        metrics: floodMetadata.metrics ?? {
            accuracy: 0,
            precision: 0,
            recall: 0,
            f1_score: 0,
            auc_roc: 0,
        },
        features,
        isFlood: isFlood,
        elevation,
    };
}

// ─── Model Status ────────────────────────────────────────────────────────────

export function getMLModelStatus() {
    return {
        floodModelLoaded: !!floodModel,
        floodMetrics: floodMetadata?.metrics || null,
    };
}
