import { useState } from 'react';
import type { DamageRow } from '@fgo-lab/schema';
import { numberFormatter } from '../../ui/i18n';

export function TargetHpCheck({ row, approximate }: { row: DamageRow; approximate: boolean }) {
  const [value, setValue] = useState('');
  const normalized = value.normalize('NFKC').trim();
  const parsed = Number(normalized.replaceAll(',', ''));
  const hp =
    /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(normalized) && Number.isSafeInteger(parsed) && parsed > 0
      ? parsed
      : null;
  const invalid = value.trim().length > 0 && hp === null;

  return (
    <details className="target-hp-check">
      <summary>敵HPと比べる</summary>
      <label>
        敵1体の残りHP
        <input
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? 'target-hp-hint target-hp-error' : 'target-hp-hint'}
        />
      </label>
      <p id="target-hp-hint">今の条件で、宝具1回のダメージ範囲と比べます。</p>
      <div aria-live="polite" aria-atomic="true">
        {invalid && <p id="target-hp-error">HPは1以上の整数で入力してください。</p>}
        {hp !== null && (
          <p>
            <strong>
              宝具Lv{row.npLevel}：{approximate ? '暫定値では' : ''}
              {row.minimum >= hp
                ? '最低ダメージで届く'
                : row.maximum < hp
                  ? '最大ダメージでも届かない'
                  : 'ダメージの乱数次第'}
            </strong>
            <br />
            {row.minimum >= hp
              ? `最低ダメージの余裕：${numberFormatter.format(row.minimum - hp)}`
              : row.maximum < hp
                ? `最大ダメージでも不足：${numberFormatter.format(hp - row.maximum)}`
                : `最低ダメージでは不足：${numberFormatter.format(hp - row.minimum)}`}
          </p>
        )}
      </div>
    </details>
  );
}
