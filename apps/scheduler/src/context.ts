/** The members of the Lambforge lambda context this function uses. */
export interface LambdaContext {
  request: {
    method: string;
    headers: Record<string, string | string[] | undefined>;
  };
  getSecret<T = Record<string, string>>(name: string): Promise<T>;
}
