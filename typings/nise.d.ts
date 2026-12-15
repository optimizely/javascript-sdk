declare module 'nise' {
  export interface FakeXMLHttpRequest {
    url: string;
    method: string;
    requestHeaders: Record<string, string>;
    timeout: number;
    respond(status: number, headers: Record<string, string>, body: string): void;
    error(): void;
  }

  export interface FakeXMLHttpRequestStatic {
    onCreate: (request: FakeXMLHttpRequest) => void;
    restore(): void;
  }

  export const fakeXhr: {
    useFakeXMLHttpRequest(): FakeXMLHttpRequestStatic;
  };
}
