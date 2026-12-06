export function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-live="polite">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="sk-row">
          <span className="sk-box sk-circle" style={{ width: 36, height: 36 }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="sk-box" style={{ width: `${42 + ((i * 17) % 28)}%`, height: 14 }} />
            <span className="sk-box" style={{ width: `${28 + ((i * 13) % 24)}%`, height: 11 }} />
          </div>
          <span className="sk-box sk-hide-sm" style={{ width: "72%", height: 14, justifySelf: "end" }} />
          <span className="sk-box sk-hide-sm" style={{ width: "56%", height: 14, justifySelf: "end" }} />
          <span className="sk-box" style={{ width: "80%", height: 14, justifySelf: "end" }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonChart({ height = 320 }: { height?: number }) {
  return (
    <div style={{ padding: "12px 16px 16px" }} aria-busy="true">
      <span className="sk-box" style={{ width: "100%", height, borderRadius: 12 }} />
    </div>
  );
}
