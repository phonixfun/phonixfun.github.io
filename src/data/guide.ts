import { MessageKey } from "./messages";
/** Short, translatable captions; the drawings carry the children's instructions. */
export const playerSteps = [
    { id: "prepare", title: "guide.prepareTitle", caption: "guide.prepareCaption", imageLabel: "guide.prepareImage" },
    { id: "seats", title: "guide.seatsTitle", caption: "guide.seatsCaption", imageLabel: "guide.seatsImage" },
    { id: "choose", title: "guide.chooseTitle", caption: "guide.chooseCaption", imageLabel: "guide.chooseImage" },
    { id: "listen", title: "guide.listenTitle", caption: "guide.listenCaption", imageLabel: "guide.listenImage" },
    { id: "record", title: "guide.recordTitle", caption: "guide.recordCaption", imageLabel: "guide.recordImage" },
    { id: "finish", title: "guide.finishTitle", caption: "guide.finishCaption", imageLabel: "guide.finishImage" },
] as const;
export type GuideStepId = typeof playerSteps[number]["id"];

export const teacherSteps: readonly { title: MessageKey; text: MessageKey }[] = [
    { title: "guide.teacherSetupTitle", text: "guide.teacherSetupText" },
    { title: "guide.teacherAssessTitle", text: "guide.teacherAssessText" },
    { title: "guide.teacherExportTitle", text: "guide.teacherExportText" },
];

export const teacherDetails: readonly { title: MessageKey; lines: readonly MessageKey[] }[] = [
    { title: "guide.storageTitle", lines: [
        "guide.recordingHelp",
        "guide.coverageHelp",
        "guide.backupHelp",
        "guide.qrHelp",
    ] },
    { title: "guide.rulesTitle", lines: [
        "guide.boardSetup",
        "guide.boardRelay",
        "guide.boardCapture",
        "guide.boardFinish",
        "guide.keyboardHelp",
    ] },
];

export const rubric: readonly { score: number; label: MessageKey; detail?: MessageKey }[] = [
    { score: 0, label: "guide.scoreIncorrect" },
    { score: 1, label: "guide.scorePartial", detail: "guide.scorePartialHint" },
    { score: 2, label: "guide.scoreCorrect" },
];
