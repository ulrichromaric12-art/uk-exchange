export default function Ticker({ items }) {
  const group = (copy) => (
    <div className="ticker-group" aria-hidden={copy === 1 ? true : undefined}>
      {items.map((item) => (
        <div className="ticker-item" key={`${copy}-${item.label}`}>
          <span className="muted">{item.label}</span>
          <span className="ticker-value">{item.value}</span>
          {item.live ? <span className="live-pill">Direct</span> : null}
        </div>
      ))}
    </div>
  );

  return (
    <div className="ticker" aria-label="Taux affichés">
      <div className="ticker-track">
        {group(0)}
        {group(1)}
      </div>
    </div>
  );
}
