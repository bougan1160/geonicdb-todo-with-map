import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  NetworkError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from '@geolonia/geonicdb-sdk';

/** 画面に出す日本語メッセージへ変換する。 */
export function describeError(error: unknown): string {
  if (error instanceof AuthenticationError) {
    return 'セッションの有効期限が切れました。もう一度ログインしてください。';
  }
  if (error instanceof AuthorizationError) {
    return 'この操作を行う権限がありません。';
  }
  if (error instanceof ValidationError) {
    return `入力内容がサーバに拒否されました: ${error.message}`;
  }
  if (error instanceof ConflictError) {
    return '同じ TODO が既に存在します。';
  }
  if (error instanceof NotFoundError) {
    return '対象の TODO が見つかりません。すでに削除された可能性があります。';
  }
  if (error instanceof RateLimitError) {
    return 'リクエストが多すぎます。しばらく待ってからもう一度お試しください。';
  }
  if (error instanceof NetworkError) {
    return '通信に失敗しました。接続を確認して再試行してください。';
  }
  console.error(error);
  return '予期しないエラーが発生しました。';
}

/** true ならログイン画面に戻す。 */
export function isSessionExpired(error: unknown): boolean {
  return error instanceof AuthenticationError;
}

/** true なら対象が既に存在しない。refetch で一覧を追従させる。 */
export function isGone(error: unknown): boolean {
  return error instanceof NotFoundError;
}
