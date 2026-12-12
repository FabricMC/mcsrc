import { notification, Progress } from "antd";
import { useObservable } from "../utils/UseObservable";
import { distinctUntilChanged, map } from "rxjs";
import { indexProgress } from "../workers/jar-index/client";
import { useEffect } from "react";
import { useT } from '../i18n/I18n';

const distinctJarIndexProgress = indexProgress.pipe(
    map(Math.round),
    distinctUntilChanged()
);

const IndexProgress = () => {
    const progress = useObservable(distinctJarIndexProgress) ?? -1;
    const percent = progress === -1 ? 100 : progress;
    return <Progress percent={percent} />;
};

const IndexProgressNotification = () => {
    const [notificationApi, contextHolder] = notification.useNotification();
    const t = useT();

    useEffect(() => {
        const sub = distinctJarIndexProgress.subscribe(progress => {
            if (progress === 0) {
                notificationApi.open({
                    key: "indexProgress",
                    placement: "bottomRight",
                    closable: false,
                    duration: 0,
                    message: t('Indexing Minecraft Jar...'),
                    description: <IndexProgress />
                });
            } else if (progress === -1) {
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
