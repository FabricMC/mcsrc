import type { Key } from "react";
import type { Viewport } from "@xyflow/react";
import { Tab } from "./Tabs";
import { selectedFile } from "../State";
import { toClassName } from "../../utils/Names";

export class InheritanceViewTab extends Tab {
    readonly className = toClassName(this.key.replace("hierarchy::", ""));
    activeView = "tree";
    scrollTop = 0;
    expanded?: Key[];
    viewport?: Viewport;

    public open(): void {
        super.open();
        selectedFile.next(undefined);
    }
}
