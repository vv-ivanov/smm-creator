export const JOB_NAMES = {
  aiPostDraft: "ai.post-draft",
  postPublish: "post.publish",
  dispatchDuePosts: "posts.dispatch-due",
} as const;

export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

export interface JobSendOptions {
  singletonKey?: string;
  startAfter?: Date | string;
  retryLimit?: number;
  retryBackoff?: boolean;
}

export interface JobsPort {
  createQueue(name: JobName): Promise<void>;
  send(name: JobName, payload: Record<string, unknown>, options?: JobSendOptions): Promise<string | null>;
  start(): Promise<void>;
  stop(options?: { graceful?: boolean; timeout?: number }): Promise<void>;
}
