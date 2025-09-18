export function calculateLayout(tree, canvasWidth, canvasHeight) {
    if (!tree || tree.length === 0) {
        return {};
    }

    const positions = {};
    const baseNodeSize = { w: 120, h: 90 };
    const maxDepth = 3;

    // Group nodes by depth
    const nodesByDepth = {};
    for (let i = 0; i <= maxDepth; i++) {
        nodesByDepth[i] = tree.filter(node => node.depth === i);
    }
    
    // Position root
    const rootNode = nodesByDepth[0][0];
    if (rootNode) {
        positions[rootNode.id] = {
            x: canvasWidth / 2,
            y: canvasHeight / 2,
            ...baseNodeSize
        };
    }

    for (let depth = 1; depth <= maxDepth; depth++) {
        const nodes = nodesByDepth[depth];
        const nodeSize = {
            w: baseNodeSize.w * (1 - depth * 0.15),
            h: baseNodeSize.h * (1 - depth * 0.15),
        };
        
        const horizontalGap = (canvasWidth / 2 - nodeSize.w/2) / maxDepth;
        
        nodes.forEach(node => {
            const parentPos = positions[node.parentId];
            if (!parentPos) return;

            const siblings = nodesByDepth[depth].filter(n => n.parentId === node.parentId);
            const siblingIndex = siblings.findIndex(n => n.id === node.id);

            let x, y;
            const ySpread = (canvasHeight / (2**depth)) * 0.8;

            if (node.brain === 'left') {
                x = parentPos.x - horizontalGap;
            } else { // right
                x = parentPos.x + horizontalGap;
            }
            
            // Simplified vertical positioning
            const parentFamily = tree.filter(n => n.parentId === node.parentId);
            const grandParent = tree.find(n => n.id === parentFamily[0]?.parentId);
            let offsetDirection = 1;
            if (grandParent) {
                 const parentIsRightChild = tree.find(n => n.id === node.parentId && n.brain === 'right');
                 if(parentIsRightChild) offsetDirection = -1;
            }
            if (node.parentId === 'root') {
                 offsetDirection = (node.brain === 'left') ? -1 : 1;
            }

            const totalHeightForSiblings = siblings.length * (nodeSize.h + 20);
            const startY = parentPos.y - totalHeightForSiblings / 2 + nodeSize.h/2;
            
            y = startY + siblingIndex * (nodeSize.h + 20);

            if(depth > 1) {
                const direction = (node.parentId.includes('-r') ? 1 : -1);
                y = parentPos.y + (ySpread/siblings.length * (siblingIndex - (siblings.length-1)/2)) * direction;
            }


            positions[node.id] = {
                x: x,
                y: y,
                ...nodeSize
            };
        });
    }

    return positions;
}
