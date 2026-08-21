import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TodoForm } from './TodoForm';

function setup(overrides: Partial<React.ComponentProps<typeof TodoForm>> = {}) {
  const props = {
    draftLocation: undefined,
    picking: false,
    onStartPicking: vi.fn(),
    onStopPicking: vi.fn(),
    onLocationChange: vi.fn(),
    onSubmit: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const { rerender } = render(<TodoForm {...props} />);
  return { ...props, rerender };
}

describe('TodoForm', () => {
  it('タイトルだけで追加できる', async () => {
    const props = setup();
    await userEvent.type(screen.getByLabelText('やること'), '牛乳を買う');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(props.onSubmit).toHaveBeenCalledWith({
      title: '牛乳を買う',
      dueDate: undefined,
      location: undefined,
    });
  });

  it('タイトルが空なら送信しない', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('空白だけのタイトルも送信しない', async () => {
    const props = setup();
    await userEvent.type(screen.getByLabelText('やること'), '   ');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('タイトルの前後の空白を落とす', async () => {
    const props = setup();
    await userEvent.type(screen.getByLabelText('やること'), '  牛乳を買う  ');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ title: '牛乳を買う' }),
    );
  });

  it('期限を付けて追加できる', async () => {
    const props = setup();
    await userEvent.type(screen.getByLabelText('やること'), '書類を出す');
    await userEvent.type(screen.getByLabelText('期限'), '2026-08-25');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ dueDate: '2026-08-25' }),
    );
  });

  it('draftLocation があれば送信に含める', async () => {
    const props = setup({ draftLocation: [139.6503, 35.6762] });
    await userEvent.type(screen.getByLabelText('やること'), '書類を出す');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ location: [139.6503, 35.6762] }),
    );
  });

  it('draftLocation を小数 5 桁で表示する', () => {
    setup({ draftLocation: [139.650312, 35.676191] });
    expect(screen.getByText('139.65031, 35.67619')).toBeInTheDocument();
  });

  it('位置未設定なら未設定と表示する', () => {
    setup();
    expect(screen.getByText('位置: 未設定')).toBeInTheDocument();
  });

  it('「地図で指定」で onStartPicking を呼ぶ', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: '地図で指定' }));
    expect(props.onStartPicking).toHaveBeenCalled();
  });

  it('picking 中は「指定をやめる」に変わり onStopPicking を呼ぶ', async () => {
    const props = setup({ picking: true });
    await userEvent.click(screen.getByRole('button', { name: '指定をやめる' }));
    expect(props.onStopPicking).toHaveBeenCalled();
  });

  it('位置をクリアすると onLocationChange(undefined) を呼ぶ', async () => {
    const props = setup({ draftLocation: [139.6, 35.6] });
    await userEvent.click(screen.getByRole('button', { name: '位置をクリア' }));
    expect(props.onLocationChange).toHaveBeenCalledWith(undefined);
  });

  it('位置未設定ならクリアボタンを出さない', () => {
    setup();
    expect(screen.queryByRole('button', { name: '位置をクリア' })).not.toBeInTheDocument();
  });

  it('送信に成功したらタイトル欄を空にする', async () => {
    setup();
    await userEvent.type(screen.getByLabelText('やること'), '牛乳を買う');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(screen.getByLabelText('やること')).toHaveValue('');
  });

  it('送信が失敗したらタイトル欄を保持する', async () => {
    setup({ onSubmit: vi.fn().mockRejectedValue(new Error('nope')) });
    await userEvent.type(screen.getByLabelText('やること'), '牛乳を買う');
    await userEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(screen.getByLabelText('やること')).toHaveValue('牛乳を買う');
  });

  describe('現在地', () => {
    const getCurrentPosition = vi.fn();

    beforeEach(() => {
      vi.stubGlobal('navigator', {
        ...navigator,
        geolocation: { getCurrentPosition },
      });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      getCurrentPosition.mockReset();
    });

    it('現在地を取得して onLocationChange を呼ぶ', async () => {
      getCurrentPosition.mockImplementation((success: PositionCallback) => {
        success({ coords: { longitude: 139.7671, latitude: 35.6812 } } as GeolocationPosition);
      });
      const props = setup();
      await userEvent.click(screen.getByRole('button', { name: '現在地を使う' }));
      expect(getCurrentPosition).toHaveBeenCalled();
      expect(props.onLocationChange).toHaveBeenCalledWith([139.7671, 35.6812]);
    });

    it('取得に失敗したら案内を出し位置なしで続行できる', async () => {
      getCurrentPosition.mockImplementation(
        (_success: PositionCallback, failure: PositionErrorCallback) => {
          failure({ code: 1, message: 'denied' } as GeolocationPositionError);
        },
      );
      const props = setup();
      await userEvent.click(screen.getByRole('button', { name: '現在地を使う' }));
      expect(getCurrentPosition).toHaveBeenCalled();
      expect(screen.getByRole('status')).toHaveTextContent('現在地を取得できませんでした');
      expect(props.onLocationChange).not.toHaveBeenCalled();
    });

    it('地図から位置が届くと現在地取得失敗の古い案内を消す', async () => {
      getCurrentPosition.mockImplementation(
        (_success: PositionCallback, failure: PositionErrorCallback) => {
          failure({ code: 1, message: 'denied' } as GeolocationPositionError);
        },
      );
      const { rerender, ...formProps } = setup();
      await userEvent.click(screen.getByRole('button', { name: '現在地を使う' }));
      expect(screen.getByRole('status')).toHaveTextContent('現在地を取得できませんでした');

      rerender(<TodoForm {...formProps} draftLocation={[139.7671, 35.6812]} />);

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });
});
