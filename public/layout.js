const BASE_NODE_SIZE = { w: 120, h: 90 };
const DEPTH_SCALE = 0.15;
const NODE_GAP = 20;
const MAX_COLLISION_ATTEMPTS = 8;

export function calculateLayout(tree, canvasWidth, canvasHeight, options = {}) {
    if (!tree || tree.length === 0) {
        return {};
    }

    const { layoutMode = 'tree' } = options;

    if (layoutMode === 'spectrum') {
        return calculateSpectrumLayout(tree, canvasWidth, canvasHeight);
    }

    if (layoutMode === 'grid') {
        return calculateBrainnessGridLayout(tree, canvasWidth, canvasHeight);
    }

    return calculateTreeLayout(tree, canvasWidth, canvasHeight);
}

function calculateTreeLayout(tree, canvasWidth, canvasHeight) {
    const positions = {};
    const placedRects = [];
    const maxDepth = Math.max(...tree.map(node => node.depth));
    const depthForSpacing = Math.max(maxDepth, 1);

    const nodesByDepth = {};
    for (let i = 0; i <= maxDepth; i++) {
        nodesByDepth[i] = tree.filter(node => node.depth === i);
    }

    const rootNode = nodesByDepth[0]?.[0];
    if (rootNode) {
        const rootSize = getNodeSizeForDepth(0);
        const rootPos = {
            x: canvasWidth / 2,
            y: canvasHeight / 2,
            ...rootSize,
        };
        positions[rootNode.id] = rootPos;
        placedRects.push(toRect(rootPos));
    }

    for (let depth = 1; depth <= maxDepth; depth++) {
        const nodes = nodesByDepth[depth] || [];
        const nodeSize = getNodeSizeForDepth(depth);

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

            const totalHeightForSiblings = siblings.length * (nodeSize.h + NODE_GAP);
            const startY = parentPos.y - totalHeightForSiblings / 2 + nodeSize.h / 2;
            let y = startY + siblingIndex * (nodeSize.h + NODE_GAP);

            if (depth > 1 && siblings.length > 0) {
                const direction = node.parentId?.includes('-r') ? 1 : -1;
                const ySpread = (canvasHeight / (2 ** depth)) * 0.8;
                y = parentPos.y + (ySpread / siblings.length * (siblingIndex - (siblings.length - 1) / 2)) * direction;
            }

            const candidate = { x, y, ...nodeSize };
            const adjusted = resolveCollision(candidate, placedRects);
            positions[node.id] = adjusted;
            placedRects.push(toRect(adjusted));
        });
    }

    return positions;
}

function calculateSpectrumLayout(tree, canvasWidth, canvasHeight) {
    const brainness = computeBrainnessMap(tree);
    const positions = {};

    const sortedNodes = [...tree].sort((a, b) => {
        const diff = brainness.get(a.id) - brainness.get(b.id);
        if (diff !== 0) return diff;
        if (a.depth !== b.depth) return a.depth - b.depth;
        return a.id.localeCompare(b.id);
    });

    const rootIndex = sortedNodes.findIndex(node => node.parentId === null);
    if (rootIndex >= 0) {
        const [rootNode] = sortedNodes.splice(rootIndex, 1);
        const middleIndex = Math.floor(sortedNodes.length / 2);
        sortedNodes.splice(middleIndex, 0, rootNode);
    }

    const nodeDetails = sortedNodes.map(node => ({
        node,
        size: getNodeSizeForDepth(node.depth)
    }));

    const totalWidth = nodeDetails.reduce((acc, detail, index) => {
        return acc + detail.size.w + (index > 0 ? NODE_GAP : 0);
    }, 0);

    let currentX = (canvasWidth - totalWidth) / 2;
    const centerY = canvasHeight / 2;

    nodeDetails.forEach(detail => {
        const posX = currentX + detail.size.w / 2;
        positions[detail.node.id] = {
            x: posX,
            y: centerY,
            w: detail.size.w,
            h: detail.size.h,
        };
        currentX += detail.size.w + NODE_GAP;
    });

    return positions;
}

function calculateBrainnessGridLayout(tree, canvasWidth, canvasHeight) {
    const positions = {};
    const brainness = computeBrainnessMap(tree);
    const originalOrder = new Map();
    tree.forEach((node, index) => {
        originalOrder.set(node.id, index);
    });

    const maxDepth = Math.max(...tree.map(node => node.depth));
    const nodesByDepth = {};
    for (let depth = 0; depth <= maxDepth; depth++) {
        nodesByDepth[depth] = tree.filter(node => node.depth === depth);
    }

    let currentY = NODE_GAP;

    for (let depth = 0; depth <= maxDepth; depth++) {
        const nodes = nodesByDepth[depth];
        if (!nodes || nodes.length === 0) {
            continue;
        }

        const size = getNodeSizeForDepth(depth);
        const columns = Math.max(nodes.length, 1);
        const totalWidth = columns * size.w + (columns - 1) * NODE_GAP;
        const startX = (canvasWidth - totalWidth) / 2 + size.w / 2;
        const rowY = currentY + size.h / 2;

        const sorted = [...nodes].sort((a, b) => {
            const diff = brainness.get(a.id) - brainness.get(b.id);
            if (diff !== 0) return diff;
            return originalOrder.get(a.id) - originalOrder.get(b.id);
        });

        const usedColumns = new Set();

        sorted.forEach(node => {
            const ratio = (brainness.get(node.id) + 1) / 2;
            let preferredColumn = Math.round(ratio * (columns - 1));
            preferredColumn = clamp(preferredColumn, 0, columns - 1);
            let columnIndex = preferredColumn;

            if (usedColumns.has(columnIndex)) {
                columnIndex = findNearestAvailableColumn(preferredColumn, columns, usedColumns);
            }

            usedColumns.add(columnIndex);

            const posX = startX + columnIndex * (size.w + NODE_GAP);
            positions[node.id] = {
                x: posX,
                y: rowY,
                w: size.w,
                h: size.h,
            };
        });

        currentY += size.h + NODE_GAP;
    }

    return positions;
}

function findNearestAvailableColumn(preferred, columns, usedColumns) {
    for (let offset = 1; offset < columns; offset++) {
        const right = preferred + offset;
        if (right < columns && !usedColumns.has(right)) {
            return right;
        }
        const left = preferred - offset;
        if (left >= 0 && !usedColumns.has(left)) {
            return left;
        }
    }
    return preferred;
}

function getNodeSizeForDepth(depth) {
    const scale = Math.max(0, 1 - depth * DEPTH_SCALE);
    const width = Math.max(BASE_NODE_SIZE.w * scale, 60);
    const height = Math.max(BASE_NODE_SIZE.h * scale, 45);
    return { w: width, h: height };
}

function resolveCollision(candidate, placedRects) {
    let adjusted = { ...candidate };
    let attempts = 0;

    while (attempts < MAX_COLLISION_ATTEMPTS) {
        const rect = toRect(adjusted);
        const hasCollision = placedRects.some(existing => rectanglesOverlap(rect, existing));
        if (!hasCollision) {
            return adjusted;
        }
        adjusted = {
            ...adjusted,
            y: adjusted.y + adjusted.h + NODE_GAP,
        };
        attempts += 1;
    }

    return adjusted;
}

function toRect(position) {
    const halfW = position.w / 2;
    const halfH = position.h / 2;
    return {
        left: position.x - halfW,
        right: position.x + halfW,
        top: position.y - halfH,
        bottom: position.y + halfH,
    };
}

function rectanglesOverlap(a, b) {
    return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

function computeBrainnessMap(tree) {
    const lookup = new Map();
    tree.forEach(node => lookup.set(node.id, node));

    const cache = new Map();

    const getScore = (node) => {
        if (cache.has(node.id)) {
            return cache.get(node.id);
        }
        if (!node.parentId) {
            cache.set(node.id, 0);
            return 0;
        }

        const parent = lookup.get(node.parentId);
        if (!parent) {
            cache.set(node.id, 0);
            return 0;
        }

        const parentScore = getScore(parent);
        const choice = node.brain === 'left' ? -1 : node.brain === 'right' ? 1 : 0;
        const score = ((parentScore * node.depth) + choice) / (node.depth + 1);
        cache.set(node.id, score);
        return score;
    };

    tree.forEach(node => {
        getScore(node);
    });

    return cache;
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}
