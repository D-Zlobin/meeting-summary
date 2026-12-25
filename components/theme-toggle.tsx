import { MoonIcon, SunIcon } from "./icons";

export type ThemeName = "dark" | "light";

interface ThemeToggleProps {
  theme: ThemeName;
  onToggle: () => void;
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const nextLabel = theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему";
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={onToggle}
      aria-label={nextLabel}
      title={nextLabel}
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
      <span className="theme-toggle-label" aria-hidden="true">
        {theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
      </span>
    </button>
  );
}
