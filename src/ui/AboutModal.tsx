import { Checkbox, Modal } from "antd";
import { useState } from "react";
import { agreedEula } from "../logic/Settings";
import { useObservable } from "../utils/UseObservable";
import { BehaviorSubject } from "rxjs";
import { useT } from '../i18n/I18n';

export const aboutModalOpen = new BehaviorSubject<boolean>(false);

const AboutModal = () => {
    const accepted = useObservable(agreedEula.observable);
    const isModalOpen = useObservable(aboutModalOpen);
    const t = useT();

    // Open modal automatically if EULA not accepted
    useState(() => {
        if (!agreedEula.value) {
            aboutModalOpen.next(true);
        }
    });

    const handleCancel = () => {
        if (!accepted) {
            return;
        }

        aboutModalOpen.next(false);
    };

    return (
        <Modal
            title={t('About mcsrc.dev')}
            closable={accepted}
            open={isModalOpen}
            onCancel={handleCancel}
            footer={null}
        >
            <p>{t("NOTE! This website is not redistributing any Minecraft code or compiled bytecode. The minecraft jar is downloaded directly from Mojang's servers to your device when you use this tool. Check your browser's network requests!")}</p>
            <Eula onAccept={() => aboutModalOpen.next(false)} />
        </Modal>
    );
};

const Eula = ({ onAccept }: { onAccept: () => void; }) => {
    const accepted = useObservable(agreedEula.observable);
    const t = useT();

    if (accepted) {
        return <></>;
    }

    return (
        <Checkbox checked={agreedEula.value} onChange={e => {
            agreedEula.value = e.target.checked;
            if (e.target.checked) {
                onAccept();
            }
        }}>
            {t('I agree to the Minecraft')}{' '}<a href="https://www.minecraft.net/en-us/eula" target="_blank" rel="noreferrer">EULA</a>{' '}{t('before using this website.')}
        </Checkbox>);
};


export default AboutModal;
