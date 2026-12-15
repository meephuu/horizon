import { describe, expect, it } from "vitest";
import { hexToHsv, hsvToHex, parseHex } from "./color";
import { colorFill, colorHex, parseProjectMeta } from "./projects/model";

describe("colour maths", () => {
  it("converts HSV to hex and back", () => {
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe("#FF0000");
    expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe("#00FF00");
    expect(hsvToHex({ h: 240, s: 1, v: 0.5 })).toBe("#000080");
    expect(hsvToHex({ h: 360, s: 0, v: 1 })).toBe("#FFFFFF");
    for (const hex of ["#3FA7D6", "#E16235", "#7A1240", "#000000", "#FFFFFF", "#12AB34"]) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });

  it("keeps the hue of a grey where it was", () => {
    expect(hexToHsv("#808080", 200)).toMatchObject({ h: 200, s: 0 });
  });

  it("reads typed hex values", () => {
    expect(parseHex("3fa7d6")).toBe("#3FA7D6");
    expect(parseHex(" #3FA7D6 ")).toBe("#3FA7D6");
    expect(parseHex("#3fa")).toBe("#33FFAA");
    expect(parseHex("#3fa7d")).toBeNull();
    expect(parseHex("blue")).toBeNull();
  });
});

describe("custom project colours", () => {
  it("are read from project.json as hex and drawn as is", () => {
    const meta = parseProjectMeta('{"name":"X","color":"#3fa7d6"}', "D:/p/x");
    expect(meta.color).toBe("#3FA7D6");
    expect(colorHex(meta.color)).toBe("#3FA7D6");
    expect(colorFill(meta.color)).toBe("rgba(63,167,214,.25)");
    expect(colorHex("ember")).toBe("#E16235");
    expect(parseProjectMeta('{"color":"#3fa"}', "D:/p/x").color).toBe("ember");
  });
});
