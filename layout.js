export function calculateLayout(tree, canvasWidth, canvasHeight, options = {}) {
    if (!tree || tree.length === 0) {
        return {};
    }

    const { layoutMode = 'tree' } = options;

    if (layoutMode === 'grid') {
        return calculateGridLayout(tree, canvasWidth, canvasHeight);
    }

    return calculateTreeLayout(tree, canvasWidth, canvasHeight);
}

function calculateTreeLayout(tree, canvasWidth, canvasHeight) {
    const positions = {};
    const baseNodeSize = { w: 120, h: 90 };
    const maxDepth = Math.max(...tree.map(node => node.depth));
    const depthForSpacing = Math.max(maxDepth, 1);

    const nodesByDepth = {};
    for (let i = 0; i <= maxDepth; i++) {
        nodesByDepth[i] = tree.filter(node => node.depth === i);
    }

    const rootNode = nodesByDepth[0]?.[0];
    if (rootNode) {
        positions[rootNode.id] = {
            x: canvasWidth / 2,
            y: canvasHeight / 2,
            ...baseNodeSize,
        };
    }

    for (let depth = 1; depth <= maxDepth; depth++) {
        const nodes = nodesByDepth[depth] || [];
        const nodeSize = {
            w: baseNodeSize.w * (1 - depth * 0.15),
            h: baseNodeSize.h * (1 - depth * 0.15),
        };

        const horizontalGap = depthForSpacing === 0
            ? 0
            : (canvasWidth / 2 - nodeSize.w / 2) / depthForSpacing;

        nodes.forEach(node => {
            const parentPos = positions[node.parentId];
            if (!parentPos) return;

            const siblings = nodes.filter(n => n.parentId === node.parentId);
            const siblingIndex = siblings.findIndex(n => n.id === node.id);

            let x;
            if (node.brain === 'left') {
                x = parentPos.x - horizontalGap;
            } else {
                x = parentPos.x + horizontalGap;
            }

            const totalHeightForSiblings = siblings.length * (nodeSize.h + 20);
            const startY = parentPos.y - totalHeightForSiblings / 2 + nodeSize.h / 2;
            let y = startY + siblingIndex * (nodeSize.h + 20);

            if (depth > 1 && siblings.length > 0) {
                const direction = node.parentId?.includes('-r') ? 1 : -1;
                const ySpread = (canvasHeight / (2 ** depth)) * 0.8;
                y = parentPos.y + (ySpread / siblings.length * (siblingIndex - (siblings.length - 1) / 2)) * direction;
            }

            positions[node.id] = {
                x,
                y,
                ...nodeSize,
            };
        });
    }

    return positions;
}

function calculateGridLayout(tree, canvasWidth, canvasHeight) {
    const positions = {};
    const sortedNodes = [...tree].sort((a, b) => {
        if (a.depth !== b.depth) return a.depth - b.depth;
        if (a.parentId === b.parentId) {
            const aIndex = a.siblingIndex ?? 0;
            const bIndex = b.siblingIndex ?? 0;
            if (aIndex !== bIndex) return aIndex - bIndex;
        }
        const parentCompare = (a.parentId || '').localeCompare(b.parentId || '');
        if (parentCompare !== 0) return parentCompare;
        return a.id.localeCompare(b.id);
    });

    const totalNodes = sortedNodes.length;
    if (totalNodes === 0) {
        return positions;
    }

    const columns = Math.ceil(Math.sqrt(totalNodes));
    const rows = Math.ceil(totalNodes / columns);

    const cellWidth = canvasWidth / Math.max(columns, 1);
    const cellHeight = canvasHeight / Math.max(rows, 1);

    const preferredWidth = Math.min(cellWidth * 0.7, 160);
    const maxHeight = Math.min(cellHeight * 0.7, 120);

    let nodeWidth = preferredWidth;
    if (nodeWidth < 60) {
        nodeWidth = Math.min(cellWidth * 0.9, 60);
    }

    let nodeHeight = nodeWidth * 0.75;

    if (nodeHeight > maxHeight) {
        nodeHeight = maxHeight;
        nodeWidth = nodeHeight / 0.75;
    }

    nodeWidth = Math.min(nodeWidth, cellWidth * 0.9);
    nodeHeight = Math.min(nodeHeight, cellHeight * 0.9);

    sortedNodes.forEach((node, index) => {
        const col = index % columns;
        const row = Math.floor(index / columns);

        positions[node.id] = {
            x: col * cellWidth + cellWidth / 2,
            y: row * cellHeight + cellHeight / 2,
            w: nodeWidth,
            h: nodeHeight,
        };
    });

    return positions;
}
