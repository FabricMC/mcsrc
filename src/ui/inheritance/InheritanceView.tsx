import { useObservable } from "../../utils/UseObservable";
import { ClassNode, inheritanceIndex } from "../../logic/Inheritance";
import { lazy } from "react";
import type { InheritanceViewTab } from "../../logic/tabs";
import { Tabs } from "antd";
import { useT } from '../../i18n/I18n';

const InheritanceTree = lazy(() => import("./InheritanceTree"));
const InheritanceGraph = lazy(() => import("./InheritanceGraph"));

export const InheritanceView = ({ tab }: { tab: InheritanceViewTab; }) => {
    const t = useT();
    const index = useObservable(inheritanceIndex);
    if (!index) return null;
    const data = index.nodes.get(tab.className) ?? new ClassNode(tab.className);

    const items = [{
        key: "tree",
        label: t('Tree'),
        children: <InheritanceTree tab={tab} data={data} />,
    }, {
        key: "graph",
        label: t('Graph'),
        children: <InheritanceGraph tab={tab} data={data} />,
    }];

    return (
        <Tabs
            defaultActiveKey={tab.activeView}
            key={`${index.jarName}:${tab.key}`}
            onChange={(key) => tab.activeView = key}
            items={items}
            centered
            styles={{ root: { height: "100%" }, body: { height: "100%" }, content: { height: "100%" } }}
        />
    );
};