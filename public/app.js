import { generateVariant } from './model.js';
import { calculateLayout } from './layout.js';

const sketch = (p) => {
    let sourceImg;
    let video;
    let useWebcam = false;
    let tree = [];
    let nodePositions = {};
    let isGenerating = false;
    let jobQueue = [];
    let activeJobs = 0;
    let layoutMode = 'tree';
    let branchCount = 2;
    let maxGenerations = 3;
    let organizeSpectrumBtn = null;
    let organizeGridBtn = null;
    let savedTreePositions = null;
    let draggingNodeId = null;
    let dragOffsetX = 0;
    let dragOffsetY = 0;
    let dragMoved = false;
    let panActive = false;
    let panLastX = 0;
    let panLastY = 0;
    const MAX_CONCURRENT_JOBS = 3;
    const MIN_GENERATIONS = 1;
    const MAX_GENERATIONS = 5;

    const fileUpload = document.getElementById('file-upload');
    const sourceToggle = document.getElementById('source-toggle');
    const generateBtn = document.getElementById('generate-btn');
    const resetBtn = document.getElementById('reset-btn');
    const themeToggle = document.getElementById('theme-toggle');
    const branchInput = document.getElementById('branch-count');
    const generationInput = document.getElementById('generation-count');
    const layoutControls = document.getElementById('layout-controls');
    const tooltip = document.getElementById('tooltip');
    const modal = document.getElementById('modal');
    const modalImg = document.getElementById('modal-img');
    const modalCaption = document.getElementById('modal-caption');
    const closeModal = document.getElementsByClassName('close')[0];

    const queuedCountEl = document.getElementById('queued-count');
    const runningCountEl = document.getElementById('running-count');
    const doneCountEl = document.getElementById('done-count');
    
    const BORDER_COLORS = {
        root: '#888',
        left: '#2B6CB0',
        right: '#C53030'
    };

    p.setup = () => {
        const canvasContainer = document.getElementById('canvas-container');
        const w = canvasContainer.offsetWidth;
        const h = canvasContainer.offsetHeight;
        const canvas = p.createCanvas(w, h);
        canvas.parent(canvasContainer);
        p.frameRate(10);

        setupDOM();
    };
    
    function setupDOM() {
        fileUpload.addEventListener('change', handleFile);
        sourceToggle.addEventListener('change', toggleSource);
        generateBtn.addEventListener('click', startGeneration);
        resetBtn.addEventListener('click', reset);
        themeToggle.addEventListener('change', toggleTheme);
        closeModal.onclick = () => modal.style.display = "none";
        branchInput.value = branchCount;
        branchInput.addEventListener('change', handleBranchChange);
        generationInput.value = maxGenerations;
        generationInput.addEventListener('change', handleGenerationChange);

        if (localStorage.getItem('theme') === 'dark') {
            document.body.classList.add('dark-theme');
            themeToggle.checked = true;
        }

        updateButtonStates();
    }
    
    function toggleTheme(e) {
        if (e.target.checked) {
            document.body.classList.add('dark-theme');
            localStorage.setItem('theme', 'dark');
        } else {
            document.body.classList.remove('dark-theme');
            localStorage.setItem('theme', 'light');
        }
    }

    function toggleSource(e) {
        useWebcam = e.target.checked;
        sourceImg = null;
        if (useWebcam) {
            if (!video) {
                video = p.createCapture(p.VIDEO);
                video.size(640, 480);
                video.hide();
            }
        } else {
            if (video) {
                video.stop();
                video.remove();
                video = null;
            }
        }
        reset();
    }

    function handleBranchChange(e) {
        const parsed = parseInt(e.target.value, 10);
        if (Number.isNaN(parsed)) {
            e.target.value = branchCount;
            return;
        }

        const clamped = Math.min(Math.max(parsed, 1), 4);
        branchCount = clamped;
        e.target.value = branchCount;

        if (!isGenerating && tree.length > 0) {
            layoutMode = 'tree';
            nodePositions = calculateLayout(tree, p.width, p.height, { layoutMode });
            savedTreePositions = null;
            updateOrganizeButtonsState();
        }
    }

    function handleGenerationChange(e) {
        const parsed = parseInt(e.target.value, 10);
        if (Number.isNaN(parsed)) {
            e.target.value = maxGenerations;
            return;
        }

        const clamped = Math.min(Math.max(parsed, MIN_GENERATIONS), MAX_GENERATIONS);
        maxGenerations = clamped;
        e.target.value = maxGenerations;

        if (!isGenerating && tree.length > 0 && layoutMode === 'tree') {
            nodePositions = calculateLayout(tree, p.width, p.height, { layoutMode });
            savedTreePositions = null;
            updateOrganizeButtonsState();
        }
    }

    function handleFile(e) {
        const file = e.target.files[0];
        if (file) {
            p.loadImage(URL.createObjectURL(file), img => {
                sourceImg = img;
                reset();
                createRootNode(sourceImg);
            });
        }
    }
    
    function createRootNode(img) {
        const gfx = p.createGraphics(640, 480);
        gfx.imageMode(p.CENTER);
        const r = 640 / 480;
        const ir = img.width / img.height;
        if (r > ir) {
             gfx.image(img, 320, 240, 640 * ir/r, 480);
        } else {
             gfx.image(img, 320, 240, 640, 480 * r/ir);
        }

        const b64 = gfx.canvas.toDataURL('image/png');
        
        tree = [{
            id: 'root',
            parentId: null,
            depth: 0,
            brain: 'root',
            img: gfx,
            srcB64: b64,
            prompt: 'Original Image'
        }];
        
        nodePositions = calculateLayout(tree, p.width, p.height, { layoutMode });
        savedTreePositions = null;
        updateButtonStates();
        updateOrganizeButtonsState();
    }

    function startGeneration() {
        if (useWebcam && video) {
            createRootNode(video.get());
        }

        if (tree.length === 0) {
            alert("Please upload an image or enable webcam first.");
            return;
        }

        const requestedGenerations = parseInt(generationInput.value, 10);
        if (!Number.isNaN(requestedGenerations)) {
            maxGenerations = Math.min(Math.max(requestedGenerations, MIN_GENERATIONS), MAX_GENERATIONS);
            generationInput.value = maxGenerations;
        }

        layoutMode = 'tree';
        if (tree.length > 0) {
            nodePositions = calculateLayout(tree, p.width, p.height, { layoutMode });
        }
        savedTreePositions = null;
        removeOrganizeButtons();

        isGenerating = true;
        p.frameRate(30);
        updateButtonStates();

        const rootNode = tree[0];
        branch(rootNode);
    }

    function branch(parentNode) {
        if (parentNode.depth >= maxGenerations) return;

        const childrenToCreate = getChildrenBrainTypes(parentNode.brain);

        childrenToCreate.forEach((brainType, index) => {
            const id = `${parentNode.id}-${brainType[0]}${index}`;
            const prompt = getPrompt(brainType, parentNode.prompt);
            
            const newNode = {
                id,
                parentId: parentNode.id,
                depth: parentNode.depth + 1,
                brain: brainType,
                img: null,
                srcB64: parentNode.srcB64,
                prompt,
                siblingIndex: index
            };
            tree.push(newNode);

            jobQueue.push({ node: newNode, parentB64: parentNode.srcB64 });
        });
        nodePositions = calculateLayout(tree, p.width, p.height, { layoutMode });
        savedTreePositions = null;
        updateProgress();
        processQueue();
    }

    function getChildrenBrainTypes(parentBrain) {
        const pattern = parentBrain === 'right' ? ['right', 'left'] : ['left', 'right'];
        const children = [];
        const count = Math.max(1, branchCount);

        for (let i = 0; i < count; i++) {
            children.push(pattern[i % pattern.length]);
        }

        return children;
    }

    function getPrompt(brainType, parentPrompt) {
        const uuid = ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
            (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)
        );
        const mutation = `variation seed: ${uuid}, ${Math.random() > 0.5 ? 'increase' : 'decrease'} abstraction level slightly.`;
        
        if (brainType === 'left') {
            return `Render a left-brain reinterpretation of the image; focus on structure; symmetry; grids; typographic overlays; muted palette; blueprint vibe; clarity over emotion. ${mutation}`;
        }
        if (brainType === 'right') {
            return `Render a right-brain reinterpretation of the image; focus on creativity; texture; abstraction; expressive brush strokes; vivid palette; emotional intensity. ${mutation}`;
        }
        return '';
    }

    async function processQueue() {
        if (activeJobs >= MAX_CONCURRENT_JOBS || jobQueue.length === 0) {
            return;
        }

        activeJobs++;
        const job = jobQueue.shift();
        updateProgress();

        try {
            console.log(`Generating node ${job.node.id} (depth: ${job.node.depth}, brain: ${job.node.brain})`);
            const resultImg = await generateVariant({ 
                base64: job.parentB64, 
                prompt: job.node.prompt,
            });

            const gfx = p.createGraphics(resultImg.width, resultImg.height);
            gfx.image(resultImg, 0, 0);

            job.node.img = gfx;
            job.node.srcB64 = gfx.canvas.toDataURL('image/png'); // for its children
            
            branch(job.node);
        } catch (error) {
            console.error(`Failed to generate node ${job.node.id}:`, error);
            // Optionally add error state to node for visual feedback
        } finally {
            activeJobs--;
            updateProgress();
            processQueue();
            if(jobQueue.length === 0 && activeJobs === 0) {
                isGenerating = false;
                p.frameRate(10);
                updateButtonStates();
                maybeCreateOrganizeButtons();
            }
        }
    }

    function reset() {
        isGenerating = false;
        jobQueue = [];
        activeJobs = 0;
        tree = [];
        nodePositions = {};
        layoutMode = 'tree';
        savedTreePositions = null;
        if (useWebcam && video) {
            // keep video running
        } else {
            sourceImg = null;
            fileUpload.value = '';
        }
        removeOrganizeButtons();
        branchInput.value = branchCount;
        generationInput.value = maxGenerations;
        updateButtonStates();
        updateProgress();
        updateOrganizeButtonsState();
    }

    function updateButtonStates() {
        generateBtn.disabled = (tree.length === 0 && !useWebcam) || isGenerating;
        resetBtn.disabled = tree.length === 0 || isGenerating;
        fileUpload.disabled = isGenerating;
        branchInput.disabled = isGenerating;
        generationInput.disabled = isGenerating;
        if (organizeSpectrumBtn) {
            organizeSpectrumBtn.disabled = isGenerating || !canOrganize();
        }
        if (organizeGridBtn) {
            organizeGridBtn.disabled = isGenerating || !canOrganize();
        }
    }

    function canOrganize() {
        return tree.length > 0 && tree.every(node => node.img);
    }

    function maybeCreateOrganizeButtons() {
        if (!layoutControls) return;

        if (!canOrganize()) {
            updateOrganizeButtonsState();
            return;
        }

        if (!organizeSpectrumBtn) {
            organizeSpectrumBtn = document.createElement('button');
            organizeSpectrumBtn.id = 'organize-spectrum-btn';
            organizeSpectrumBtn.type = 'button';
            organizeSpectrumBtn.textContent = 'Organize: Spectrum';
            organizeSpectrumBtn.addEventListener('click', handleOrganizeSpectrum);
            layoutControls.appendChild(organizeSpectrumBtn);
        }

        if (!organizeGridBtn) {
            organizeGridBtn = document.createElement('button');
            organizeGridBtn.id = 'organize-grid-btn';
            organizeGridBtn.type = 'button';
            organizeGridBtn.textContent = 'Organize: Grid';
            organizeGridBtn.addEventListener('click', handleOrganizeGrid);
            layoutControls.appendChild(organizeGridBtn);
        }

        updateOrganizeButtonsState();
        updateButtonStates();
    }

    function removeOrganizeButtons() {
        if (organizeSpectrumBtn) {
            organizeSpectrumBtn.removeEventListener('click', handleOrganizeSpectrum);
            organizeSpectrumBtn.remove();
            organizeSpectrumBtn = null;
        }
        if (organizeGridBtn) {
            organizeGridBtn.removeEventListener('click', handleOrganizeGrid);
            organizeGridBtn.remove();
            organizeGridBtn = null;
        }
        savedTreePositions = null;
    }

    function updateOrganizeButtonsState() {
        const activeSpectrum = layoutMode === 'spectrum';
        const activeGrid = layoutMode === 'grid';

        if (organizeSpectrumBtn) {
            organizeSpectrumBtn.textContent = 'Organize: Spectrum';
            organizeSpectrumBtn.disabled = isGenerating || !canOrganize();
            organizeSpectrumBtn.setAttribute('aria-pressed', activeSpectrum);
            organizeSpectrumBtn.title = activeSpectrum ? 'Restore tree layout' : 'Arrange nodes along a spectrum';
        }

        if (organizeGridBtn) {
            organizeGridBtn.textContent = 'Organize: Grid';
            organizeGridBtn.disabled = isGenerating || !canOrganize();
            organizeGridBtn.setAttribute('aria-pressed', activeGrid);
            organizeGridBtn.title = activeGrid ? 'Restore tree layout' : 'Arrange nodes on a grid';
        }
    }

    function handleOrganizeSpectrum() {
        if (!canOrganize()) return;

        if (layoutMode === 'spectrum') {
            restoreTreeLayout();
        } else {
            setLayoutMode('spectrum');
        }

        updateOrganizeButtonsState();
    }

    function handleOrganizeGrid() {
        if (!canOrganize()) return;

        if (layoutMode === 'grid') {
            restoreTreeLayout();
        } else {
            setLayoutMode('grid');
        }

        updateOrganizeButtonsState();
    }

    function setLayoutMode(newMode) {
        if (layoutMode === newMode || tree.length === 0) return;

        if (layoutMode === 'tree' && newMode !== 'tree') {
            savedTreePositions = clonePositions(nodePositions);
        }

        layoutMode = newMode;
        nodePositions = calculateLayout(tree, p.width, p.height, { layoutMode });
    }

    function restoreTreeLayout() {
        layoutMode = 'tree';
        if (savedTreePositions) {
            nodePositions = clonePositions(savedTreePositions);
        } else {
            nodePositions = calculateLayout(tree, p.width, p.height, { layoutMode });
        }
        savedTreePositions = null;
    }

    function clonePositions(positions) {
        const cloned = {};
        Object.entries(positions || {}).forEach(([id, pos]) => {
            cloned[id] = { ...pos };
        });
        return cloned;
    }

    function updateProgress() {
        queuedCountEl.textContent = jobQueue.length;
        runningCountEl.textContent = activeJobs;
        const doneCount = tree.filter(n => n.img).length;
        doneCountEl.textContent = doneCount;
    }

    function findNodeAtPoint(x, y) {
        for (let i = tree.length - 1; i >= 0; i--) {
            const node = tree[i];
            const pos = nodePositions[node.id];
            if (!pos) continue;
            if (x > pos.x - pos.w / 2 && x < pos.x + pos.w / 2 &&
                y > pos.y - pos.h / 2 && y < pos.y + pos.h / 2) {
                return { node, pos };
            }
        }
        return null;
    }


    p.draw = () => {
        p.background(getComputedStyle(document.body).getPropertyValue('--bg-color'));

        if (useWebcam && !sourceImg && tree.length === 0) {
            if (video) {
                p.push();
                p.translate(p.width / 2, p.height / 2);
                p.imageMode(p.CENTER);
                p.image(video, 0, 0, 640, 480);
                p.pop();
            }
        }

        if (tree.length === 0) return;

        // Draw connections
        p.stroke(getComputedStyle(document.body).getPropertyValue('--border-color'));
        p.strokeWeight(1);
        tree.forEach(node => {
            if (node.parentId && nodePositions[node.id] && nodePositions[node.parentId]) {
                const pos = nodePositions[node.id];
                const parentPos = nodePositions[node.parentId];
                p.line(pos.x, pos.y, parentPos.x, parentPos.y);
            }
        });

        // Draw nodes
        p.noStroke();
        let hoveredNode = null;
        Object.entries(nodePositions).forEach(([id, pos]) => {
            const node = tree.find(n => n.id === id);
            if (!node) return;

            const isHovered = p.mouseX > pos.x - pos.w / 2 && p.mouseX < pos.x + pos.w / 2 &&
                              p.mouseY > pos.y - pos.h / 2 && p.mouseY < pos.y + pos.h / 2;
            
            if (isHovered) {
                hoveredNode = node;
            }

            // Border
            p.fill(BORDER_COLORS[node.brain]);
            p.rectMode(p.CENTER);
            const borderWidth = isHovered ? 4 : 2;
            p.rect(pos.x, pos.y, pos.w + borderWidth * 2, pos.h + borderWidth * 2, 8);

            // Image
            if (node.img) {
                p.imageMode(p.CENTER);
                p.image(node.img, pos.x, pos.y, pos.w, pos.h);
            } else {
                p.fill(getComputedStyle(document.body).getPropertyValue('--border-color'));
                p.rect(pos.x, pos.y, pos.w, pos.h, 6);
                if (isGenerating) {
                    p.push();
                    p.translate(pos.x, pos.y);
                    p.stroke(getComputedStyle(document.body).getPropertyValue('--text-color'));
                    p.strokeWeight(1);
                    p.rotate(p.frameCount * 0.1);
                    p.line(0, -5, 0, 5);
                    p.line(-5, 0, 5, 0);
                    p.pop();
                }
            }
            
            // Label
            p.fill(getComputedStyle(document.body).getPropertyValue('--text-color'));
            p.textAlign(p.CENTER, p.TOP);
            p.textSize(10);
            let label = `${node.brain.charAt(0).toUpperCase() + node.brain.slice(1)} ${node.depth}`;
            if (node.depth > 0) {
                 const parent = tree.find(n=>n.id === node.parentId);
                 const siblingIndex = parent ? tree.filter(n=> n.parentId === parent.id).findIndex(n=>n.id===node.id) : 0;
                 label += `.${siblingIndex+1}`
            }
            p.text(label, pos.x, pos.y + pos.h / 2 + 5);

        });

        // Tooltip
        if (hoveredNode) {
            tooltip.style.display = 'block';
            tooltip.style.left = `${p.mouseX + 15}px`;
            tooltip.style.top = `${p.mouseY + 15}px`;
            tooltip.innerHTML = `<b>${hoveredNode.brain}</b> (depth ${hoveredNode.depth})<hr style="margin: 4px 0; border-color: var(--border-color);"><small>${hoveredNode.prompt}</small>`;
        } else {
            tooltip.style.display = 'none';
        }
    };

    p.mousePressed = () => {
        dragMoved = false;
        draggingNodeId = null;
        panActive = false;

        if (!isGenerating && layoutMode === 'tree') {
            const hit = findNodeAtPoint(p.mouseX, p.mouseY);
            if (hit) {
                draggingNodeId = hit.node.id;
                dragOffsetX = p.mouseX - hit.pos.x;
                dragOffsetY = p.mouseY - hit.pos.y;
                savedTreePositions = null;
                return;
            }
        }

        if (tree.length === 0) return;
        panActive = true;
        panLastX = p.mouseX;
        panLastY = p.mouseY;
    };

    p.mouseDragged = () => {
        if (draggingNodeId && layoutMode === 'tree') {
            const pos = nodePositions[draggingNodeId];
            if (!pos) return;

            pos.x = p.mouseX - dragOffsetX;
            pos.y = p.mouseY - dragOffsetY;
            dragMoved = true;
            return;
        }

        if (!panActive) return;

        const dx = p.mouseX - panLastX;
        const dy = p.mouseY - panLastY;
        if (dx === 0 && dy === 0) return;

        Object.values(nodePositions).forEach(pos => {
            if (!pos) return;
            pos.x += dx;
            pos.y += dy;
        });

        panLastX = p.mouseX;
        panLastY = p.mouseY;
        dragMoved = true;
    };

    p.mouseReleased = () => {
        draggingNodeId = null;
        panActive = false;
    };

    p.mouseClicked = () => {
        if(isGenerating || draggingNodeId || dragMoved) {
            dragMoved = false;
            return;
        }
        dragMoved = false;

        Object.entries(nodePositions).forEach(([id, pos]) => {
            const node = tree.find(n => n.id === id);
            if (!node || !node.img) return;

            if (p.mouseX > pos.x - pos.w / 2 && p.mouseX < pos.x + pos.w / 2 &&
                p.mouseY > pos.y - pos.h / 2 && p.mouseY < pos.y + pos.h / 2) {
                
                modal.style.display = "flex";
                modalImg.src = node.img.canvas.toDataURL();
                modalCaption.textContent = node.prompt;
            }
        });
    };

    p.windowResized = () => {
        const canvasContainer = document.getElementById('canvas-container');
        const w = canvasContainer.offsetWidth;
        const h = canvasContainer.offsetHeight;
        p.resizeCanvas(w, h);
        nodePositions = calculateLayout(tree, p.width, p.height, { layoutMode });
    };
};

new p5(sketch);
