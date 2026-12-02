export default function Stepper({ steps, current }) {
  return (
    <nav className="stepper" aria-label="Progression de la vente">
      <ol>
        {steps.map((label, index) => {
          const state = index < current ? "done" : index === current ? "current" : "todo";
          return (
            <li key={label} className={`step step-${state}`} aria-current={index === current ? "step" : undefined}>
              <span className="step-index" aria-hidden="true">{index < current ? "✓" : index + 1}</span>
              <span className="step-label">
                {label}
                {index < current ? <span className="sr-only">, terminé</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
