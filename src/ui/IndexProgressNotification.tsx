import { notification, Progress } from "antd";
import { useObservable } from "../utils/UseObservable";
import { indexProgress } from "../workers/jar-index/client";
import { distinctUntilChanged, map } from "rxjs";
import { useEffect } from "react";
import { useT } from '../i18n/I18n';

const indexing = indexProgress.pipe(
    map(progress => progress >= 0),
    distinctUntilChanged()
);

const IndexProgress = () => {
    const progress = useObservable(indexProgress);
    if (!progress) return <>Preparing index…</>;
    return <Progress percent={progress === -1 ? 100 : progress} />;
};

const IndexProgressNotification = () => {
    const [notificationApi, contextHolder] = notification.useNotification();
    const t = useT();

    useEffect(() => {
        const sub = indexing.subscribe(active => {
            if (active) {
                notificationApi.open({
                    key: "indexProgress",
                    placement: "bottomRight",
                    closable: false,
                    duration: 0,
                    message: t('Indexing Minecraft Jar...'),
                    description: <IndexProgress />
                });
            } else {
                notificationApi.destroy("indexProgress");
            }
        });

        return () => {
            sub.unsubscribe();
        };
    }, [notificationApi, t]);

    return contextHolder;
};

export default IndexProgressNotification;
