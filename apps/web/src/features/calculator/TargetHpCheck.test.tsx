// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TargetHpCheck } from './TargetHpCheck';

afterEach(cleanup);

const row = { npLevel: 2, minimum: 90_000, average: 100_000, maximum: 110_000 };

describe('TargetHpCheck', () => {
  it('accepts grouped full-width HP and compares the inclusive damage boundaries', () => {
    render(<TargetHpCheck row={row} approximate={false} />);
    const input = screen.getByLabelText('敵1体の残りHP');

    fireEvent.change(input, { target: { value: '９０，０００' } });
    expect(screen.getByText('宝具Lv2：最低ダメージで届く')).toBeTruthy();
    expect(screen.getByText('最低ダメージの余裕：0')).toBeTruthy();

    fireEvent.change(input, { target: { value: '110000' } });
    expect(screen.getByText('宝具Lv2：ダメージの乱数次第')).toBeTruthy();
    expect(screen.getByText('最低ダメージでは不足：20,000')).toBeTruthy();

    fireEvent.change(input, { target: { value: '110001' } });
    expect(screen.getByText('宝具Lv2：最大ダメージでも届かない')).toBeTruthy();
    expect(screen.getByText('最大ダメージでも不足：1')).toBeTruthy();
  });

  it('labels approximate damage and recalculates when the selected row changes', () => {
    const { rerender } = render(<TargetHpCheck row={row} approximate={true} />);
    const input = screen.getByLabelText('敵1体の残りHP');
    fireEvent.change(input, { target: { value: '100000' } });
    expect(screen.getByText('宝具Lv2：暫定値ではダメージの乱数次第')).toBeTruthy();
    rerender(
      <TargetHpCheck
        row={{ npLevel: 3, minimum: 110_000, average: 120_000, maximum: 130_000 }}
        approximate={false}
      />,
    );
    expect(screen.getByText('宝具Lv3：最低ダメージで届く')).toBeTruthy();
    expect(screen.getByText('最低ダメージの余裕：10,000')).toBeTruthy();
  });

  it('does not show a verdict for invalid HP or after clearing the input', () => {
    render(<TargetHpCheck row={row} approximate={false} />);
    const input = screen.getByLabelText('敵1体の残りHP');
    for (const value of ['0', '-1', '1.5', '1e7', '1,2', '9007199254740992']) {
      fireEvent.change(input, { target: { value } });
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByText('HPは1以上の整数で入力してください。')).toBeTruthy();
      expect(screen.queryByText(/宝具Lv2：/)).toBeNull();
    }
    fireEvent.change(input, { target: { value: '' } });
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(screen.queryByText('HPは1以上の整数で入力してください。')).toBeNull();
  });
});
