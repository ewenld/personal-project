interface Props {
  label: string;
  /** value on the right, e.g. "+10 pdv/h" */
  meta?: string;
  onClick: () => void;
  disabled?: boolean;
}

/**
 * Action card (Figma « Projet Rising », node 1722:146): bold label on the left, value on the right.
 * Reusable for any action of the home screen.
 */
export function ActionCard({ label, meta, onClick, disabled = false }: Props) {
  return (
    <button type="button" className="action-card" onClick={onClick} disabled={disabled}>
      <span>{label}</span>
      {meta && <span className="ac-meta">{meta}</span>}
    </button>
  );
}

export const BoostPill = () => <span className="boost">x2 boost</span>;
