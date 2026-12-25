import type { MeetingExample } from "@/lib/meeting-examples";
import { MEETING_EXAMPLES } from "@/lib/meeting-examples";
import { ArrowIcon, FileIcon } from "./icons";

interface MeetingExamplesProps {
  disabled: boolean;
  onSelect: (example: MeetingExample) => void;
}

export function MeetingExamples({ disabled, onSelect }: MeetingExamplesProps) {
  return (
    <section className="examples-section" aria-labelledby="examples-title">
      <div className="section-heading">
        <div>
          <h2 id="examples-title">Примеры встреч</h2>
          <p>Нет готовой расшифровки? Попробуйте один из сценариев.</p>
        </div>
        <span className="examples-count">{MEETING_EXAMPLES.length} примера</span>
      </div>
      <div className="examples-grid">
        {MEETING_EXAMPLES.map((example) => (
          <article key={example.id} className="example-card">
            <div className="example-topline">
              <span className="example-icon">
                <FileIcon />
              </span>
              <span className="example-tag">{example.tag}</span>
            </div>
            <h3>{example.title}</h3>
            <p>{example.description}</p>
            <button
              className="example-button"
              type="button"
              data-example-id={example.id}
              disabled={disabled}
              onClick={() => onSelect(example)}
            >
              <span>Использовать пример</span>
              <ArrowIcon />
            </button>
          </article>
        ))}
      </div>
      <noscript>
        <p className="input-error">Для работы приложения включите JavaScript.</p>
      </noscript>
    </section>
  );
}
