declare module "node:sqlite" {
  export class StatementSync {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    all(...params: unknown[]): any[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    get(...params: unknown[]): any;
    run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  }

  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
