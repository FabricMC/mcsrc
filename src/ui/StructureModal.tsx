import { Modal } from "antd";
import { useEffect, useState } from "react";
import { useObservable } from "../utils/UseObservable";
import { showStructureEvent } from "../logic/Keybinds";
import StructureView from "./StructureView";
import { useT } from '../i18n/I18n';

const StructureModal = () => {
    const showEvent = useObservable(showStructureEvent);
    const [open, setOpen] = useState(false);
    const t = useT();

    useEffect(() => {
        if (showEvent) {
            setOpen(true);
        }
    }, [showEvent]);

    return (
        <Modal
            title={t('Structure')}
            open={open}
            onCancel={() => setOpen(false)}
            footer={null}
            width={"fit-content"}
            styles={{ body: { maxHeight: "70vh", overflow: "auto" } }}
        >
            <StructureView onNavigate={() => setOpen(false)} />
        </Modal>
    );
};

export default StructureModal;