import { useId } from "react";
import { ChevronDown } from "lucide-react";
import type { Connection } from "../lib/chart-connections";
import "./reading-connections.css";

interface Props {
  connections: readonly Connection[];
  activeIndex?: number;
  onChange?: (index: number) => void;
}

export function ReadingConnections({ connections, activeIndex = 0, onChange }: Props) {
  const id = useId();
  if (!connections.length) return null;
  const interactive = Boolean(onChange && connections.length > 1);
  return <ul className="reading-connections" aria-label="这个字在盘里的关系">
    {connections.map(({ title, text, targets }, index) => {
      const current = !interactive || index === activeIndex;
      const body = id + "-" + index;
      return <li key={title + targets.map(t => t.id + t.at).join("/")} data-current={current || undefined}>
        {interactive ? <button type="button" aria-expanded={current} aria-controls={body}
          onClick={() => onChange?.(current ? -1 : index)}>
          {title}<ChevronDown size={15} aria-hidden="true" />
        </button> : <strong>{title}</strong>}
        <p id={body} hidden={!current}>{text}</p>
      </li>;
    })}
  </ul>;
}
