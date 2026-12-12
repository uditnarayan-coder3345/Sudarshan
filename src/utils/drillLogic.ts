export type DrillScenarioId = 'flood' | 'cyclone' | 'heatwave' | 'wildfire';

export interface DrillOption {
  id: string;
  text: string;
  /** 2 = best practice, 1 = survivable but risky, 0 = unsafe */
  score: 0 | 1 | 2;
  feedback: string;
}

export interface DrillStep {
  id: string;
  prompt: string;
  options: DrillOption[];
}

export interface DrillScenario {
  id: DrillScenarioId;
  label: string;
  emoji: string;
  brief: string;
  steps: DrillStep[];
}

export type DrillAnswer = string | 'timeout';

export const STEP_SECONDS = 25;
export const MAX_STEP_SCORE = 2;

export const SCENARIOS: DrillScenario[] = [
  {
    id: 'flood',
    label: 'Flood',
    emoji: '🌊',
    brief: 'Water is rising fast. Six decisions, twenty-five seconds each.',
    steps: [
      {
        id: 'fl-street',
        prompt: 'Water reaches your doorstep at night and keeps rising.',
        options: [
          {
            id: 'fl-street-a',
            text: 'Take the go-bag, move to a higher floor and keep the phone charged',
            score: 2,
            feedback: 'Going up buys time and keeps you out of moving water. Keep your bag and phone with you.',
          },
          {
            id: 'fl-street-b',
            text: 'Drive to the next town right now',
            score: 0,
            feedback: 'Night-time driving into floodwater is a leading cause of flood deaths — you cannot see the depth.',
          },
          {
            id: 'fl-street-c',
            text: 'Move valuables to the basement and wait',
            score: 0,
            feedback: 'Basements fill first and trap people. Never shelter below the water level.',
          },
        ],
      },
      {
        id: 'fl-car',
        prompt: 'Your car stalls in water that is now moving across the road.',
        options: [
          {
            id: 'fl-car-a',
            text: 'Leave the car and walk to higher ground away from the current',
            score: 2,
            feedback: 'A stalled car can float and be swept away. Get out early, upstream and uphill.',
          },
          {
            id: 'fl-car-b',
            text: 'Stay inside and wait for someone to help',
            score: 1,
            feedback: 'Call for help, but do not wait inside a car in moving water — it can be lifted in 30 cm of flow.',
          },
          {
            id: 'fl-car-c',
            text: 'Keep cranking the starter to get the engine going',
            score: 0,
            feedback: 'Restarting wastes the seconds you need to escape and can flood the electrics.',
          },
        ],
      },
      {
        id: 'fl-bridge',
        prompt: 'A footbridge has 15 cm of fast water running over it.',
        options: [
          {
            id: 'fl-bridge-a',
            text: 'Turn back and take the longer high route',
            score: 2,
            feedback: 'Fast water 15 cm deep can knock an adult over. The detour is always worth it.',
          },
          {
            id: 'fl-bridge-b',
            text: 'Cross slowly while holding the railing',
            score: 1,
            feedback: 'Still risky — a current can lift your feet even with a handhold.',
          },
          {
            id: 'fl-bridge-c',
            text: 'Cross quickly while the water is shallow',
            score: 0,
            feedback: 'Speed does not beat a current. This is how most flood deaths on foot happen.',
          },
        ],
      },
      {
        id: 'fl-power',
        prompt: 'Water is entering the ground floor and the sockets are still live.',
        options: [
          {
            id: 'fl-power-a',
            text: 'Keep clear of wet switches, get upstairs and call the power utility',
            score: 2,
            feedback: 'Never touch electrics in or near water. Let the utility isolate the supply.',
          },
          {
            id: 'fl-power-b',
            text: 'Wade in and switch off the mains',
            score: 0,
            feedback: 'Standing in water while touching a live switch can be fatal.',
          },
          {
            id: 'fl-power-c',
            text: 'Unplug appliances from the dry side of the room',
            score: 1,
            feedback: 'Only safe if you are completely dry and the socket is dry — otherwise it is a lethal gamble.',
          },
        ],
      },
      {
        id: 'fl-evacuate',
        prompt: 'An evacuation order comes in. Your elderly neighbour lives alone next door.',
        options: [
          {
            id: 'fl-evacuate-a',
            text: 'Go now, help them take medicines and documents, and leave together',
            score: 2,
            feedback: 'Leaving before the water arrives, with medicines and ID, is the safest possible outcome.',
          },
          {
            id: 'fl-evacuate-b',
            text: 'Wait for official transport to collect them',
            score: 1,
            feedback: 'Reasonable if transport is minutes away — but check that someone has actually told them.',
          },
          {
            id: 'fl-evacuate-c',
            text: 'Leave them a note and go',
            score: 0,
            feedback: 'An isolated neighbour who does not see the note is exactly who is lost in floods.',
          },
        ],
      },
      {
        id: 'fl-water',
        prompt: 'The water recedes and you are thirsty.',
        options: [
          {
            id: 'fl-water-a',
            text: 'Drink sealed bottles, or boil stored water for a full minute first',
            score: 2,
            feedback: 'Floodwater contaminates wells and pipes. Sealed or boiled water is the only safe choice.',
          },
          {
            id: 'fl-water-b',
            text: 'Drink from the kitchen tap — it ran clear',
            score: 0,
            feedback: 'Clear water can still carry sewage and bacteria after flooding. Treat it first.',
          },
          {
            id: 'fl-water-c',
            text: 'Drink well water after letting it settle',
            score: 1,
            feedback: 'Settling removes mud, not germs. Purify with tablets or boiling.',
          },
        ],
      },
    ],
  },
  {
    id: 'cyclone',
    label: 'Cyclone',
    emoji: '🌀',
    brief: 'A cyclone is six hours out. Six decisions, twenty-five seconds each.',
    steps: [
      {
        id: 'cy-warning',
        prompt: 'A cyclone warning is issued six hours before landfall.',
        options: [
          {
            id: 'cy-warning-a',
            text: 'Secure loose items, charge devices, fill water containers',
            score: 2,
            feedback: 'The last calm hours are for water, power and clearing anything the wind can turn into a missile.',
          },
          {
            id: 'cy-warning-b',
            text: 'Tape an X on the windows and do nothing else',
            score: 1,
            feedback: 'Tape does not stop glass breaking. Useful only if you have already done the real preparation.',
          },
          {
            id: 'cy-warning-c',
            text: 'Go out to watch the sea and take photos',
            score: 0,
            feedback: 'Storm surge and flying debris kill people who go outside during warnings.',
          },
        ],
      },
      {
        id: 'cy-window',
        prompt: 'The windows begin flexing and a pane cracks.',
        options: [
          {
            id: 'cy-window-a',
            text: 'Move to an interior room away from windows with a mattress and shoes',
            score: 2,
            feedback: 'An interior room with no external walls is the safest place in a windstorm.',
          },
          {
            id: 'cy-window-b',
            text: 'Open the windows to equalise the pressure',
            score: 0,
            feedback: 'Pressure myths cause injuries. Opening windows lets the wind inside and turns objects into projectiles.',
          },
          {
            id: 'cy-window-c',
            text: 'Stand at the window to watch the debris fly',
            score: 0,
            feedback: 'Glass and debris are the main cause of cyclone injuries indoors.',
          },
        ],
      },
      {
        id: 'cy-surge',
        prompt: 'A storm surge warning names your street as a risk zone.',
        options: [
          {
            id: 'cy-surge-a',
            text: 'Leave now for higher ground or a designated shelter',
            score: 2,
            feedback: 'Surge water is the deadliest part of a cyclone. Move before the roads flood.',
          },
          {
            id: 'cy-surge-b',
            text: 'Move valuables upstairs and shelter in the attic',
            score: 1,
            feedback: 'Better than staying down, but attics can trap you. A designated shelter is safer.',
          },
          {
            id: 'cy-surge-c',
            text: 'Wait for the calm of the eye and then decide',
            score: 0,
            feedback: 'The eye is a trap — winds return from the opposite direction with no warning.',
          },
        ],
      },
      {
        id: 'cy-cables',
        prompt: 'A power line is down across the path outside.',
        options: [
          {
            id: 'cy-cables-a',
            text: 'Assume it is live, keep at least 10 m back and report it',
            score: 2,
            feedback: 'Downed lines can energise wet ground metres away. Distance and a call to the utility are the answer.',
          },
          {
            id: 'cy-cables-b',
            text: 'Step over it carefully',
            score: 0,
            feedback: 'Touching or stepping near a live line is often fatal.',
          },
          {
            id: 'cy-cables-c',
            text: 'Move it aside with a wooden stick',
            score: 0,
            feedback: 'Wood is not a reliable insulator when wet, and the line may still be live.',
          },
        ],
      },
      {
        id: 'cy-neighbour',
        prompt: 'Your neighbour’s roof is peeling off in the wind.',
        options: [
          {
            id: 'cy-neighbour-a',
            text: 'Call emergency services and shelter them in your safe room once the wind drops',
            score: 2,
            feedback: 'Going outside mid-storm is deadly. Help them the moment it is safe, and keep the call going.',
          },
          {
            id: 'cy-neighbour-b',
            text: 'Run out now and bring them across',
            score: 0,
            feedback: 'Flying debris during a cyclone is lethal, even a few metres away.',
          },
          {
            id: 'cy-neighbour-c',
            text: 'Shout instructions from your doorway',
            score: 1,
            feedback: 'Staying inside is right, but shouting will not be heard over the wind — call them.',
          },
        ],
      },
      {
        id: 'cy-after',
        prompt: 'Forty-eight hours later, taps are dry and streets are full of debris.',
        options: [
          {
            id: 'cy-after-a',
            text: 'Use stored water, boil anything doubtful and keep out of standing water',
            score: 2,
            feedback: 'Post-storm water carries sewage and disease. Treat every drop and stay out of the puddles.',
          },
          {
            id: 'cy-after-b',
            text: 'Walk through the flooded street to find a working tap',
            score: 0,
            feedback: 'Standing water hides live cables, sharp debris and contamination.',
          },
          {
            id: 'cy-after-c',
            text: 'Drink from the tank on the roof',
            score: 1,
            feedback: 'Roof tanks are often contaminated by storm water — boil before drinking.',
          },
        ],
      },
    ],
  },
  {
    id: 'heatwave',
    label: 'Heatwave',
    emoji: '☀️',
    brief: 'A red heat alert grips the city. Six decisions, twenty-five seconds each.',
    steps: [
      {
        id: 'hw-warning',
        prompt: 'A red heatwave alert is issued and the afternoon peaks at 47°C.',
        options: [
          {
            id: 'hw-warning-a',
            text: 'Stay indoors, hydrate steadily and check on vulnerable neighbours',
            score: 2,
            feedback: 'Avoiding peak sun, sipping water and checking on the vulnerable is exactly what a red alert asks for.',
          },
          {
            id: 'hw-warning-b',
            text: 'Finish the outdoor work now while the sky is still clear',
            score: 0,
            feedback: 'Exertion in peak heat is how healthy adults collapse with heatstroke.',
          },
          {
            id: 'hw-warning-c',
            text: 'Drink strong coffee and keep moving to stay alert',
            score: 1,
            feedback: 'Caffeine and activity both add to dehydration. Water and rest are the priority.',
          },
        ],
      },
      {
        id: 'hw-dizzy',
        prompt: 'You feel dizzy, nauseous and stop sweating while walking home.',
        options: [
          {
            id: 'hw-dizzy-a',
            text: 'Stop, move to shade, loosen clothing, cool your skin and sip water',
            score: 2,
            feedback: 'No sweating with dizziness is heatstroke until proven otherwise — cool down and get help fast.',
          },
          {
            id: 'hw-dizzy-b',
            text: 'Keep walking so you reach home sooner',
            score: 0,
            feedback: 'Continuing exertion can push heatstroke into a life-threatening collapse.',
          },
          {
            id: 'hw-dizzy-c',
            text: 'Drink a large bottle of ice-cold water in one go',
            score: 1,
            feedback: 'Cooling is right, but gulping ice water can cause cramps. Sip steadily and cool the skin.',
          },
        ],
      },
      {
        id: 'hw-powercut',
        prompt: 'The power fails and the fan and AC stop during the hottest hour.',
        options: [
          {
            id: 'hw-powercut-a',
            text: 'Move to the coolest room, shade windows, use damp cloths and open up after sunset',
            score: 2,
            feedback: 'Passive cooling and a damp cloth keep your core temperature down without power.',
          },
          {
            id: 'hw-powercut-b',
            text: 'Close every window and light candles for light',
            score: 0,
            feedback: 'A sealed hot room plus open flame is a heat and fire risk. Never use candles as a heatwave light source.',
          },
          {
            id: 'hw-powercut-c',
            text: 'Run a petrol generator inside the living room',
            score: 0,
            feedback: 'Running a generator indoors produces carbon monoxide — it can kill within minutes.',
          },
        ],
      },
      {
        id: 'hw-neighbour',
        prompt: 'The elderly neighbour next door does not answer the door.',
        options: [
          {
            id: 'hw-neighbour-a',
            text: 'Knock again, call out, and if there is no answer call for help and check on them',
            score: 2,
            feedback: 'Older people dehydrate fast and may be too weak to answer. A prompt check saves lives.',
          },
          {
            id: 'hw-neighbour-b',
            text: 'Assume they are sleeping and check tomorrow',
            score: 0,
            feedback: 'During a red heat alert, silence is a warning sign, not a reason to wait.',
          },
          {
            id: 'hw-neighbour-c',
            text: 'Leave a note and check again in the evening',
            score: 1,
            feedback: 'Better than nothing, but hours matter in extreme heat — check now.',
          },
        ],
      },
      {
        id: 'hw-water',
        prompt: 'The water supply is intermittent and only one jug is left.',
        options: [
          {
            id: 'hw-water-a',
            text: 'Ration it for drinking, keep it covered, and find the nearest water point',
            score: 2,
            feedback: 'Drinking water comes first. Covered, rationed water plus a refill plan beats guessing.',
          },
          {
            id: 'hw-water-b',
            text: 'Drink less to make it last several days',
            score: 0,
            feedback: 'Skipping water in extreme heat causes heat exhaustion. Find more water instead.',
          },
          {
            id: 'hw-water-c',
            text: 'Use the jug for washing and drink from the tap when it returns',
            score: 1,
            feedback: 'Hygiene matters, but drinking water must be prioritised during a heat emergency.',
          },
        ],
      },
      {
        id: 'hw-collapse',
        prompt: 'Someone collapses with hot, dry skin and confusion.',
        options: [
          {
            id: 'hw-collapse-a',
            text: 'Call emergency services, move them to shade, cool them with water and fanning',
            score: 2,
            feedback: 'This is heatstroke — a medical emergency. Cool them while help is on the way.',
          },
          {
            id: 'hw-collapse-b',
            text: 'Give them lots of cold water to drink immediately',
            score: 0,
            feedback: 'A confused person can choke, and drinking alone does not cool a heatstroke victim.',
          },
          {
            id: 'hw-collapse-c',
            text: 'Let them rest in the sun while you fetch a doctor',
            score: 0,
            feedback: 'Leaving them in the heat makes it worse. Shade and active cooling come first.',
          },
        ],
      },
    ],
  },
  {
    id: 'wildfire',
    label: 'Wildfire',
    emoji: '🔥',
    brief: 'A wildfire is closing in on your area. Six decisions, twenty-five seconds each.',
    steps: [
      {
        id: 'wf-smoke',
        prompt: 'You smell smoke and the sky turns orange near your home.',
        options: [
          {
            id: 'wf-smoke-a',
            text: 'Check official alerts, close windows and vents, and prepare your go-bag',
            score: 2,
            feedback: 'Confirm the threat, keep smoke out and get ready to leave before the order comes.',
          },
          {
            id: 'wf-smoke-b',
            text: 'Open the windows to see where the smoke is coming from',
            score: 0,
            feedback: 'Opening up pulls smoke and embers indoors. Keep the building sealed.',
          },
          {
            id: 'wf-smoke-c',
            text: 'Ignore it — wildfires rarely reach built-up areas',
            score: 0,
            feedback: 'Embers travel kilometres ahead of the fire front and start new fires on roofs.',
          },
        ],
      },
      {
        id: 'wf-evac',
        prompt: 'An evacuation order is issued for your street.',
        options: [
          {
            id: 'wf-evac-a',
            text: 'Leave immediately by the designated route with your go-bag and pets',
            score: 2,
            feedback: 'Leaving early on a known route is the single most important wildfire decision.',
          },
          {
            id: 'wf-evac-b',
            text: 'Wait to see whether the fire actually comes closer',
            score: 0,
            feedback: 'Waiting until you can see flames removes your escape time and traps you in traffic.',
          },
          {
            id: 'wf-evac-c',
            text: 'Stay and hose down the roof as the fire arrives',
            score: 1,
            feedback: 'Only trained people should defend a building. For everyone else, evacuate.',
          },
        ],
      },
      {
        id: 'wf-drive',
        prompt: 'You are driving out and smoke cuts visibility to a few metres.',
        options: [
          {
            id: 'wf-drive-a',
            text: 'Use headlights, close the vents, keep moving on the road and turn back if fire crosses it',
            score: 2,
            feedback: 'Slow, deliberate driving with closed vents keeps you out of the smoke and off the fire.',
          },
          {
            id: 'wf-drive-b',
            text: 'Speed up to get through the smoke as fast as possible',
            score: 1,
            feedback: 'Speed in near-zero visibility causes crashes. Move steadily, not fast.',
          },
          {
            id: 'wf-drive-c',
            text: 'Pull over under a tree to wait out the smoke',
            score: 0,
            feedback: 'Trees and dry brush next to the road are exactly where the fire travels. Never stop there.',
          },
        ],
      },
      {
        id: 'wf-trapped',
        prompt: 'Flames block the road ahead and behind.',
        options: [
          {
            id: 'wf-trapped-a',
            text: 'Move to a cleared area or water, call emergency services and signal your position',
            score: 2,
            feedback: 'Bare ground or water with a call for help is the best chance when escape routes close.',
          },
          {
            id: 'wf-trapped-b',
            text: 'Run uphill away from the flames',
            score: 0,
            feedback: 'Fire moves uphill faster than you can run. Head downhill or to cleared ground.',
          },
          {
            id: 'wf-trapped-c',
            text: 'Hide in dry grass and wait',
            score: 0,
            feedback: 'Dry grass is fuel. It will burn around you in seconds.',
          },
        ],
      },
      {
        id: 'wf-ember',
        prompt: 'Embers are landing on your roof and gutters.',
        options: [
          {
            id: 'wf-ember-a',
            text: 'If it is safe, wet the roof and gutters, then leave when told',
            score: 2,
            feedback: 'Knocking down embers buys time, but your life still comes before the building.',
          },
          {
            id: 'wf-ember-b',
            text: 'Climb onto the roof with a garden hose as the fire front arrives',
            score: 0,
            feedback: 'Being on a roof during a fire front is extremely dangerous. Do not do this untrained.',
          },
          {
            id: 'wf-ember-c',
            text: 'Ignore the embers and keep packing',
            score: 1,
            feedback: 'Packing is important, but embers can ignite the roof in minutes — check and damp them.',
          },
        ],
      },
      {
        id: 'wf-return',
        prompt: 'The fire has passed and you want to go home.',
        options: [
          {
            id: 'wf-return-a',
            text: 'Wait for the all-clear, wear a mask, and watch for hot spots and damaged utilities',
            score: 2,
            feedback: 'Returning only after the all-clear avoids hidden hot spots, smoke and downed lines.',
          },
          {
            id: 'wf-return-b',
            text: 'Go back immediately to check your belongings',
            score: 0,
            feedback: 'Hot spots and weakened structures can injure or kill people after the flames are gone.',
          },
          {
            id: 'wf-return-c',
            text: 'Turn the gas and electricity back on yourself',
            score: 0,
            feedback: 'Damaged utilities should only be restored by professionals. Doing it yourself risks fire and shock.',
          },
        ],
      },
    ],
  },
];

export const scenarioMaxScore = (scenario: DrillScenario): number =>
  scenario.steps.length * MAX_STEP_SCORE;

export interface DrillResult {
  score: number;
  maxScore: number;
  percent: number;
  bestChoices: number;
  riskyChoices: number;
  unsafeChoices: number;
  missed: number;
  missedPrompts: string[];
}

export function scoreRun(
  scenario: DrillScenario,
  answers: Record<string, DrillAnswer>,
): DrillResult {
  let score = 0;
  let bestChoices = 0;
  let riskyChoices = 0;
  let unsafeChoices = 0;
  let missed = 0;
  const missedPrompts: string[] = [];

  for (const step of scenario.steps) {
    const answer = answers[step.id];
    const option = step.options.find((o) => o.id === answer);
    if (!option) {
      missed += 1;
      missedPrompts.push(step.prompt);
      continue;
    }
    score += option.score;
    if (option.score === MAX_STEP_SCORE) bestChoices += 1;
    else if (option.score === 1) {
      riskyChoices += 1;
      missedPrompts.push(step.prompt);
    } else {
      unsafeChoices += 1;
      missedPrompts.push(step.prompt);
    }
  }

  const maxScore = scenarioMaxScore(scenario);
  return {
    score,
    maxScore,
    percent: maxScore ? Math.round((score / maxScore) * 100) : 0,
    bestChoices,
    riskyChoices,
    unsafeChoices,
    missed,
    missedPrompts,
  };
}

export interface DrillRank {
  title: string;
  note: string;
  tone: 'success' | 'warning' | 'danger';
}

export function rankFor(percent: number): DrillRank {
  if (percent >= 90) {
    return {
      title: 'Drill master',
      note: 'You would act on instinct. Run it again in a month to keep the reflex sharp.',
      tone: 'success',
    };
  }
  if (percent >= 70) {
    return {
      title: 'Ready responder',
      note: 'Solid instincts with a few gaps. Review the ones you missed and run it again.',
      tone: 'success',
    };
  }
  if (percent >= 45) {
    return {
      title: 'Needs practice',
      note: 'Some choices would put you at risk. Read the explanations, then repeat the drill.',
      tone: 'warning',
    };
  }
  return {
    title: 'High risk',
    note: 'Several answers would be dangerous in a real event. Study the feedback and try again.',
    tone: 'danger',
  };
}
