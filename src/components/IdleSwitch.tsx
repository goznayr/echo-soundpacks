type Props = {
  checked: boolean;
  onChange: (next: boolean) => void;
  id: string;
  label?: string;
  hint?: string;
};

export function IdleSwitch({
  checked,
  onChange,
  id,
  label = "Not in use colours",
  hint = "Show the country’s flag colours while the Echo is idle.",
}: Props) {
  return (
    <div className="idle-switch">
      <div>
        <label htmlFor={id}>{label}</label>
        {hint ? <small>{hint}</small> : null}
      </div>
      <button
        id={id}
        type="button"
        className={`switch ${checked ? "on" : ""}`}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}
