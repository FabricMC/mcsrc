import { Modal, Progress } from "antd";
import { animationFrameScheduler, auditTime } from "rxjs";
import { minecraftLoadProgress, queuedMinecraftVersions } from "../logic/MinecraftApi";
import { useObservable } from "../utils/UseObservable";
import { t, useT } from '../i18n/I18n';

const progressTitles = {
    downloading: t('Downloading Minecraft Jar'),
    remapping: t('Remapping Minecraft Jar'),
    opening: t('Opening Minecraft Jar'),
};

const displayedMinecraftLoadProgress = minecraftLoadProgress.pipe(
    auditTime(0, animationFrameScheduler)
);

const ProgressModal = () => {
    const progress = useObservable(displayedMinecraftLoadProgress);
    const queuedVersions = useObservable(queuedMinecraftVersions) ?? [];
    const stage = progress?.stage ?? "downloading";
    const t = useT();

    return (
        <Modal
            title={progressTitles[stage]}
            open={progress !== undefined}
            footer={null}
            closable={false}
        >
            <p>{t('Minecraft {0}', progress?.version as string)}</p>
            <Progress
                percent={progress?.percent ?? 0}
                format={value => `${Math.round(value ?? 0)}%`}
                styles={{ track: { transition: "none" } }}
            />
            {queuedVersions.length > 0 && <p>{t('Queued: {0}', queuedVersions.join(", "))}</p>}
        </Modal>
    );
};

export default ProgressModal;
