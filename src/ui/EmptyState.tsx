import React from "react";
import { GithubOutlined, SearchOutlined, LinkOutlined, BranchesOutlined, CopyOutlined, CodeOutlined, AimOutlined } from '@ant-design/icons';
import { Card, Typography, Space, Tooltip, theme } from 'antd';
import { classesList } from "../logic/JarFile";
import { openCodeTab } from "../logic/tabs";
import { useObservable } from "../utils/UseObservable";
import { useT } from '../i18n/I18n';

const { Title, Paragraph } = Typography;
const { useToken } = theme;

export const EmptyState = () => {
    const { token } = useToken();
    const outerClasses = useObservable(classesList);
    const t = useT();

    const openRandomClass = () => {
        if (outerClasses && outerClasses.length > 0) {
            const filteredClasses = outerClasses.filter(cls => !cls.endsWith('package-info.class'));
            if (filteredClasses.length > 0) {
                const randomIndex = Math.floor(Math.random() * filteredClasses.length);
                openCodeTab(filteredClasses[randomIndex]);
            }
        }
    };

    const features = [
        {
            icon: <LinkOutlined style={{ fontSize: "18px", color: "#722ed1" }} />,
            title: t('Version Comparison'),
            description: t('Select "Compare" in the version selection dropdown to compare two versions side by side and see what changed')
        },
        {
            icon: <BranchesOutlined style={{ fontSize: "18px", color: "#eb2f96" }} />,
            title: t('Inheritance Visualization'),
            description: t("Right-click anywhere in the class view and select 'Show Inheritance Hierarchy' to see a visual graph of the class's inheritance tree")
        },
        {
            icon: <SearchOutlined style={{ fontSize: "18px", color: "#52c41a" }} />,
            title: t('Find References'),
            description: t("Right-click on any declaration and select 'Find References' to see a list of all places that reference that class, method, or field")
        },
        {
            icon: <AimOutlined style={{ fontSize: "18px", color: "#1890ff" }} />,
            title: t('Go to Declaration'),
            description: t("Ctrl/Cmd + Click or right click and select 'Go to Declaration' on any class, method, or field to jump to its declaration site")
        },
        {
            icon: <CopyOutlined style={{ fontSize: "18px", color: "#faad14" }} />,
            title: t('Mixin / Class Tweaker String'),
            description: t("Right-click on any class, method, or field and select 'Copy Mixin Target' or 'Copy Class Tweaker Target' to copy a string you can use in your mixin or class tweaker configs")
        },
        {
            icon: <CodeOutlined style={{ fontSize: "18px", color: "#f5222d" }} />,
            title: t('Bytecode View'),
            description: t('In the settings menu enable "Show Bytecode" to see the java bytecode for the current class')
        }
    ];

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                height: "100%",
                color: token.colorText,
                overflowY: "auto",
                fontFamily: token.fontFamily
            }}
        >
            <Space orientation="vertical" size="large" align="center" style={{ padding: "2rem", margin: "auto" }}>
                <img
                    src="/mcsrc_favicon.svg"
                    alt={t('mcsrc logo')}
                    style={{
                        width: "120px",
                        height: "120px"
                    }}
                />

                <Paragraph style={{
                    fontSize: "18px",
                    marginBottom: 0,
                    color: token.colorTextSecondary,
                    textAlign: "center",
                    fontWeight: "500",
                }}>
                    {t('mcsrc.dev is a browser-based tool for viewing decompiled Minecraft Java Edition source code')}
                </Paragraph>

                <Paragraph style={{
                    fontSize: "14px",
                    marginBottom: 0,
                    color: token.colorTextTertiary,
                    textAlign: "center"
                }}>
                    {t('Select a file from the tree on the left to get started, or')}{" "}
                    <a
                        onClick={openRandomClass}
                        style={{
                            color: token.colorPrimary,
                            cursor: "pointer",
                            textDecoration: "underline"
                        }}
                    >
                        {t('open a random class')}
                    </a>
                </Paragraph>

                <div style={{ width: "100%", maxWidth: "700px" }}>
                    <Card
                        style={{
                            background: token.colorBgElevated,
                            border: `1px solid ${token.colorBorderSecondary}`,
                            marginBottom: "24px"
                        }}
                        styles={{ body: { padding: "1.5rem" } }}
                    >
                        <Title level={4} style={{
                            marginTop: 0,
                            marginBottom: "1rem",
                            color: token.colorTextHeading
                        }}>
                            {t('How It Works')}
                        </Title>
                        <ul style={{
                            margin: 0,
                            paddingLeft: "1.5rem",
                            color: token.colorTextSecondary,
                            lineHeight: "1.8"
                        }}>
                            <li>{t("The Minecraft jar is downloaded directly from Mojang's servers to your device when you use this tool.")}</li>
                            <li>{t('Decompilation happens entirely in your browser')}</li>
                            <li>{t('No Minecraft code or bytecode is redistributed by this website')}</li>
                            <li>{t('Powered by the')} <a href="https://github.com/Vineflower/vineflower" target="_blank" rel="noreferrer" style={{ color: token.colorPrimary }}>Vineflower</a> {t('decompiler via the')} <a href="https://www.npmjs.com/package/@run-slicer/vf" target="_blank" rel="noreferrer" style={{ color: token.colorPrimary }}>@run-slicer/vf</a> {t('project')}</li>
                        </ul>
                    </Card>

                    <div>
                        <Title level={4} style={{
                            marginTop: 0,
                            marginBottom: "1rem",
                            color: token.colorTextHeading
                        }}>
                            {t('Features')}
                        </Title>
                        <div style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "0.75rem",
                            margin: 0
                        }}>
                            {features.map((feature, index) => (
                                <Tooltip key={index} title={feature.description} placement="top">
                                    <div style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "0.5rem",
                                        cursor: "help",
                                        padding: "0.5rem",
                                        borderRadius: "4px",
                                        transition: "background 0.2s",
                                        color: token.colorText
                                    }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.background = token.colorBgTextHover;
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.background = "transparent";
                                        }}>
                                        {feature.icon}
                                        <span>
                                            {feature.title}
                                        </span>
                                    </div>
                                </Tooltip>
                            ))}
                        </div>
                    </div>
                </div>

                <a
                    href="https://github.com/FabricMC/mcsrc"
                    target="_blank"
                    rel="noreferrer"
                    style={{
                        color: token.colorText,
                        textDecoration: "none",
                        padding: "0.75rem 1.5rem",
                        background: token.colorBgContainer,
                        border: `1px solid ${token.colorBorder}`,
                        borderRadius: "6px",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.5rem",
                        transition: "all 0.2s",
                        marginTop: "24px"
                    }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.background = token.colorBgTextHover;
                        e.currentTarget.style.borderColor = token.colorBorderSecondary;
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.background = token.colorBgContainer;
                        e.currentTarget.style.borderColor = token.colorBorder;
                    }}
                >
                    <GithubOutlined style={{ fontSize: "20px" }} />
                    {t('Star on GitHub')}
                </a>
            </Space>
        </div>
    );
};
