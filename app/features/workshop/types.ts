export type BlocklyApi = typeof import("blockly");
export type BlocklyWorkspace = import("blockly").WorkspaceSvg;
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
};

export type RuntimeStep = {
  blockId: string;
  label: string;
  action?: "on" | "off";
};

export type RuntimeSnapshot = {
  step: number;
  lightOn: boolean;
  message: string;
  activeId: string | null;
};
