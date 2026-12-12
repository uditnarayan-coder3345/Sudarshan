// GSM 03.38 character accounting for the broadcast composer.
// English composes as GSM-7 (160/153 units); non-GSM characters such as emoji
// fall back to UCS-2 (70/67 units).

const GSM_BASIC = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà".split(
    "",
  ),
);
const GSM_EXTENDED = new Set(["^", "{", "}", "\\", "[", "~", "]", "|", "€"]);

export interface SmsSegmentInfo {
  encoding: "GSM-7" | "UCS-2";
  characters: number;
  units: number;
  segments: number;
  perSegment: number;
}

export function getSmsSegmentInfo(text: string): SmsSegmentInfo {
  const characters = [...text].length;
  if (characters === 0) {
    return {
      encoding: "GSM-7",
      characters: 0,
      units: 0,
      segments: 0,
      perSegment: 160,
    };
  }

  const isGsm = [...text].every(
    (character) => GSM_BASIC.has(character) || GSM_EXTENDED.has(character),
  );
  const units = isGsm
    ? [...text].reduce(
        (total, character) =>
          total + (GSM_EXTENDED.has(character) ? 2 : 1),
        0,
      )
    : text.length;
  const singleSegment = isGsm ? 160 : 70;
  const multiSegment = isGsm ? 153 : 67;
  const segments =
    units <= singleSegment ? 1 : Math.ceil(units / multiSegment);

  return {
    encoding: isGsm ? "GSM-7" : "UCS-2",
    characters,
    units,
    segments,
    perSegment: units <= singleSegment ? singleSegment : multiSegment,
  };
}

export function formatSegmentLabel(info: SmsSegmentInfo): string {
  if (info.characters === 0) return "0 characters · 0 SMS segments";
  return `${info.characters} characters · ${info.segments} SMS segment${
    info.segments === 1 ? "" : "s"
  } · ${info.encoding}`;
}
