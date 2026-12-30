export type BlocklyApi = typeof import("blockly");
export type BlocklyWorkspace = import("blockly").WorkspaceSvg;
export type BlocklyWorkspaceBase = import("blockly").Workspace;
export type BlocklyBlock = import("blockly").Block;

export type Program = {
  start: string;
  repeat: string;
  compare: string;
  ifElse: string;
  setLed: string;
  off: string;
  wait: string;
  operator: "LT" | "GT";
  threshold: number;
  brightness: number;
  color: string;
  waitSeconds: number;
  thenAction: "on" | "off";
};

export type RuntimePhase = "idle" | "start" | "repeat" | "sample" | "judge" | "action" | "wait";
export type RuntimeBranch = "then" | "else";

export type RuntimeStep = {
  blockId: string;
  label: string;
  phase: RuntimePhase;
  action?: "on" | "off";
  delayMs?: number;
  condition?: boolean;
  branch?: RuntimeBranch;
};

export type RuntimeSnapshot = {
  sampledInput: number | null;
  feedback: string;
  step: number;
  lightOn: boolean;
  hasOutput: boolean;
  message: string;
  activeId: string | null;
  round: number;
  phase: RuntimePhase;
  condition: boolean | null;
  branch: RuntimeBranch | null;
  action: "on" | "off" | null;
  waitMs: number | null;
};
