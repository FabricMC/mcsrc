// oxlint-disable typescript/no-base-to-string
import { Tree, Dropdown, message } from 'antd';
import type { GetRef, TreeDataNode, TreeProps, MenuProps } from 'antd';
import { CaretDownFilled } from '@ant-design/icons';
import { catchError, combineLatest, map, Observable, of, switchMap } from 'rxjs';
import { classPaths, jarClasses } from '../logic/JarFile';
import { useObservable } from '../utils/UseObservable';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Key } from 'antd/es/table/interface';
import { openCodeTab } from '../logic/tabs';
import { minecraftJar, type MinecraftJar } from '../logic/MinecraftApi';
import { decompileClass, getDecompilerOptions } from '../logic/Decompiler';
import { selectedFile, referencesQuery } from '../logic/State';
import { autoJarIndex, compactPackages, displayLambdas, supportsPermalinking } from '../logic/Settings';
import { ClassDataIcon, JavaIcon, PackageIcon } from './intellij-icons';
import { DEFAULT_VERSION, vineflowerVersionToPermalinkVersion } from '../logic/vineflower/versions';
import { classNameFromClassFilePath, dottedClassNameFromClassName, isClassFilePath, toClassName, withoutClassExtension, type ClassFilePath } from '../utils/Names';

const treeClasses = combineLatest([jarClasses, autoJarIndex.observable]).pipe(
    switchMap(([{ index, classes }, enabled]) => {
        const plain = { classes, classData: null };
        if (!enabled) return of(plain);
        return index.classData.pipe(
            map(data => data ? { classes, classData: new Map(data.map(entry => [entry.className, entry])) } : plain),
            catchError(error => {
                console.error("Failed to load class icons", error);
                return of(plain);
            })
        );
    })
);

const fileTree: Observable<TreeDataNode[]> = combineLatest([treeClasses, compactPackages.observable]).pipe(
    map(([{ classes, classData }, compact]) => {
        const dirs = new Map<string, TreeDataNode[]>();
        dirs.set('', []);

        for (const classPath of classes) {
            const className = classNameFromClassFilePath(classPath);
            const i = className.lastIndexOf('/');
            const dirPath = className.slice(0, i);

            if (!dirs.has(dirPath)) {
                const parts = dirPath.split('/');
                parts.forEach((p, i) => {
                    const parent = parts.slice(0, i).join('/');
                    const current = parent === '' ? p : `${parent}/${p}`;

                    if (!dirs.has(current)) {
                        dirs.set(current, []);
                        dirs.get(parent)!.push({
                            title: p,
                            key: current,
                            icon: <PackageIcon style={{ fontSize: '16px' }} />,
                            children: [],
                            isLeaf: false,
                        });
                    };
                });
            };

            const data = classData?.get(className);
            dirs.get(dirPath)!.push({
                title: className.slice(i + 1),
                key: classPath,
                isLeaf: true,
                icon: data
                    ? <ClassDataIcon data={data} style={{ fontSize: '16px' }} />
                    : <JavaIcon style={{ fontSize: '16px' }} />,
            });
        }

        function traverse(dir: string, parent: TreeDataNode) {
            const nodes = dirs.get(dir)!;

            if (compact && nodes.length === 1 && !nodes[0].isLeaf) {
                const node = nodes[0];
                parent.title = `${parent.title?.toString()}/${node.title?.toString()}`;
                traverse(node.key as string, parent);
            } else {
                for (const node of nodes) {
                    parent.children!.push(node);

                    if (!node.isLeaf) {
                        traverse(node.key as string, node);
                    };
                }
            }

            parent.children!.sort((a, b) => {
                if (a.isLeaf && !b.isLeaf) return +1;
                if (!a.isLeaf && b.isLeaf) return -1;
                return a.title! < b.title! ? -1 : +1;
            });
        }

        const root: TreeDataNode[] = [];
        traverse('', { title: '', key: '', children: root });

        return root;
    })
);

const selectedFileKeys = selectedFile.pipe(
    map(file => file ? [file] : [])
);

function getPathKeys(filePath: string): Key[] {
    const parts = filePath.split('/').slice(0, -1);
    const result: string[] = [];
    for (let i = 0; i < parts.length; i++) {
        result.push(parts.slice(0, i + 1).join('/'));
    }
    return result;
}

const handleCopyContent = async (path: ClassFilePath, jar: MinecraftJar) => {
    try {
        message.loading({ content: 'Decompiling...', key: 'copy-content' });
        const result = await decompileClass(classNameFromClassFilePath(path), jar.jar, {
            options: getDecompilerOptions(displayLambdas.value)
        });
        await navigator.clipboard.writeText(result.source);
        message.success({ content: 'Content copied to clipboard', key: 'copy-content' });
    } catch (e) {
        console.error(e);
        message.error({ content: 'Failed to copy content', key: 'copy-content' });
    }
};

interface ContextMenuInfo {
    x: number;
    y: number;
    key: string;
    isLeaf: boolean;
}

const getMenuItems = (
    contextMenu: ContextMenuInfo | null,
    handleCopyItem: (path: ClassFilePath) => void,
    jar: MinecraftJar | undefined,
    permalinkingSupported: boolean,
): MenuProps['items'] => {
    if (!contextMenu) return [];

    const path = contextMenu.key;
    const isFile = isClassFilePath(path);
    const packagePath = isFile ? dottedClassNameFromClassName(classNameFromClassFilePath(path)) : withoutClassExtension(path);
    const filename = path.split('/').pop() || '';
    const linkPath = withoutClassExtension(path);
    const link = jar && permalinkingSupported ? `https://mcsrc.dev/${vineflowerVersionToPermalinkVersion(DEFAULT_VERSION)}/${jar.version}/${linkPath}` : '';

    const renderLabel = (title: string, value: string) => (
        <div style={{ display: 'flex', gap: '24px', justifyContent: 'space-between', alignItems: 'center', minWidth: '300px' }}>
            <span style={{ whiteSpace: 'nowrap' }}>{title}</span>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginLeft: 'auto' }}>
                <span style={{
                    color: 'rgba(255, 255, 255, 0.45)',
                    fontSize: '12px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    maxWidth: '250px'
                }} title={value}>
                    {value}
                </span>
            </div>
        </div>
    );

    return [
        {
            key: 'copy-package-path',
            label: renderLabel('Copy Package Path', packagePath),
            onClick: () => {
                void navigator.clipboard.writeText(packagePath);
                message.success('Package Path copied');
            }
        },
        {
            key: 'copy-path',
            label: renderLabel('Copy Path', path),
            onClick: () => {
                void navigator.clipboard.writeText(path);
                message.success('Path copied');
            }
        },
        {
            key: 'copy-filename',
            label: renderLabel('Copy Filename', filename),
            onClick: () => {
                void navigator.clipboard.writeText(filename);
                message.success('Filename copied');
            }
        },
        {
            key: 'copy-package-unpick-scope',
            label: renderLabel('Copy Package Unpick Scope', `@scope package ${packagePath.replaceAll("/", ".")}`),
            onClick: () => {
                void navigator.clipboard.writeText(`@scope package ${packagePath.replaceAll("/", ".")}`);
                message.success('Package Unpick Scope copied');
            }
        },
        {
            key: 'copy-link',
            label: renderLabel('Copy Link', link),
            onClick: () => {
                if (link) {
                    void navigator.clipboard.writeText(link);
                    message.success('Link copied');
                }
            },
            disabled: !link || !isFile
        },
        {
            key: 'copy-content',
            label: 'Copy File Content',
            onClick: () => {
                if (isFile) handleCopyItem(path);
            },
            disabled: !isFile
        },
        {
            key: 'find-all-references',
            label: 'Find All References',
            onClick: () => {
                referencesQuery.next(toClassName(path));
            },
            disabled: !isFile
        },
    ];
};

const FileList = () => {
    const tree = useRef<GetRef<typeof Tree.DirectoryTree>>(null);
    const [height, setHeight] = useState(0);
    const [expandedKeys, setExpandedKeys] = useState<Key[]>(() =>
        selectedFile.value ? getPathKeys(selectedFile.value) : ['net', 'net/minecraft']
    );
    const [contextMenu, setContextMenu] = useState<ContextMenuInfo | null>(null);

    const measureTree = useCallback((container: HTMLDivElement | null) => {
        if (!container) return;
        const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height));
        observer.observe(container);
        return () => observer.disconnect();
    }, []);

    const jar = useObservable(minecraftJar);
    const permalinkingSupported = useObservable(supportsPermalinking);
    const selectedKeys = useObservable(selectedFileKeys);
    const classes = useObservable(classPaths);
    const onSelect: TreeProps['onSelect'] = useCallback((selectedKeys: Key[]) => {
        if (selectedKeys.length === 0) return;
        const key = selectedKeys[0];
        if (typeof key !== "string" || !isClassFilePath(key) || !classes.has(key)) return;
        openCodeTab(key);
    }, [classes]);

    const treeData = useObservable(fileTree);
    const selectedPath = selectedKeys?.[0];
    const canRevealSelection = height > 0 && !!treeData && !!selectedPath && classes?.has(selectedPath);

    useEffect(() => {
        if (!canRevealSelection) return;
        const parents = getPathKeys(selectedPath);
        setExpandedKeys(keys => {
            const missing = parents.filter(key => !keys.includes(key));
            return missing.length ? [...keys, ...missing] : keys;
        });
        // DirectoryTree applies expanded keys in an effect before the row can be scrolled into view.
        const frame = requestAnimationFrame(() => tree.current?.scrollTo({ key: selectedPath }));
        return () => cancelAnimationFrame(frame);
    }, [selectedPath, canRevealSelection]);

    useEffect(() => {
        const closeMenu = () => setContextMenu(null);
        document.addEventListener('click', closeMenu);
        return () => document.removeEventListener('click', closeMenu);
    }, []);

    const onRightClick: TreeProps['onRightClick'] = useCallback(({ event, node }: any) => {
        setContextMenu({
            x: event.clientX,
            y: event.clientY,
            key: node.key as string,
            isLeaf: !!node.isLeaf
        });
    }, []);

    const menuItems = useMemo(() => getMenuItems(contextMenu, (path) => {
        if (jar) {
            void handleCopyContent(path, jar);
        }
    }, jar, permalinkingSupported), [contextMenu, jar, permalinkingSupported]);

    return (
        <div ref={measureTree} style={{ height: '100%' }}>
            <Tree.DirectoryTree
                ref={tree}
                height={height}
                showLine
                motion={0}
                switcherIcon={({ expanded }) => (
                    <CaretDownFilled className={expanded ? "file-tree-switcher-icon" : "file-tree-switcher-icon file-tree-switcher-icon-collapsed"} />
                )}
                selectedKeys={selectedKeys}
                onSelect={onSelect}
                treeData={height > 0 ? treeData : undefined}
                expandedKeys={expandedKeys}
                onExpand={setExpandedKeys}
                onRightClick={onRightClick}
                titleRender={(nodeData) => (
                    <span title={nodeData.title?.toString()} style={{ userSelect: "none" }}>{nodeData.title?.toString()}</span>
                )}
            />
            {contextMenu && (
                <div key={contextMenu.key + contextMenu.x + contextMenu.y} style={{ position: 'fixed', left: contextMenu.x, top: contextMenu.y, zIndex: 1000 }}>
                    <Dropdown
                        menu={{ items: menuItems }}
                        open={true}
                        trigger={['click']}
                    >
                        <span />
                    </Dropdown>
                </div>
            )}
        </div>
    );
};

export default FileList;
