import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export function Glyphe({ taille }: { taille: number }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#FF5C9A",
      }}
    >
      <div
        style={{
          width: taille * 0.46,
          height: taille * 0.6,
          background: "#141414",
          transform: "rotate(-4deg)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: taille * 0.05,
          padding: taille * 0.07,
        }}
      >
        {[1, 0.7, 1, 0.5].map((l, i) => (
          <div key={i} style={{ height: taille * 0.035, width: `${l * 100}%`, background: "#F5F5F3" }} />
        ))}
      </div>
    </div>
  );
}

export default function Icon() {
  return new ImageResponse(<Glyphe taille={512} />, size);
}
