import styles from './Editor.module.css';

export function Slider({
  label,
  value,
  zoom,
  max = zoom ? 300 : 100,
  disabled,
  change
}: {
  label: string;
  value: number;
  zoom?: boolean;
  max?: number;
  disabled?: boolean;
  change: (value: number) => void;
}) {
  return (
    <label className={styles.slider}>
      {label}
      <input
        type="range"
        min={zoom ? 100 : 0}
        max={max}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.currentTarget.valueAsNumber)}
      />
      <span>
        {value}
        {zoom && '%'}
      </span>
    </label>
  );
}
