import { ImageResponse } from "next/og";
import { Glyphe } from "./icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<Glyphe taille={180} />, size);
}
