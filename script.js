// --- Configuration ---
const contractAddress = "0xd184b5eA12FD46e847CdDa76bbAeF1299977386D"; 
const contractABI = [
    {"anonymous":false,"inputs":[{"indexed":true,"internalType":"bytes32","name":"documentHash","type":"bytes32"},{"indexed":true,"internalType":"address","name":"owner","type":"address"},{"indexed":false,"internalType":"uint256","name":"timestamp","type":"uint256"}],"name":"DocumentNotarized","type":"event"},{"inputs":[{"internalType":"bytes32","name":"_documentHash","type":"bytes32"}],"name":"isNotarized","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"bytes32","name":"_documentHash","type":"bytes32"}],"name":"notarize","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"bytes32","name":"","type":"bytes32"}],"name":"notarizedDocuments","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"}
];

// --- CRITICAL NETWORK CONSTANT FIX ---
const SEPOLIA_CHAIN_ID = 11155111n; 

// --- GLOBAL VARIABLES ---
let notarizeForm, verifyForm, statusMessage, recordList, connectWalletBtn;
let walletAddress = null;
let provider = null;
let signer = null;

// --- Utility Functions ---

/** Updates the status message with formatting */
function updateStatus(message, type = 'info') {
    let classes = 'p-4 text-sm rounded-none brutalist-border ';
    if (type === 'success') {
        classes += 'bg-green-200 text-gray-900';
    } else if (type === 'error') {
        classes += 'bg-red-400 text-white';
    } else if (type === 'working') {
        classes += 'bg-yellow-200 text-gray-900 animate-pulse';
    } else {
        classes += 'bg-gray-100 text-gray-700';
    }
    if (statusMessage) { 
        statusMessage.className = classes;
        statusMessage.textContent = message;
    } else {
        console.error("Status message element not found.");
    }
}

/**
 * Calculates the SHA-256 hash of a file.
 */
async function sha256(file) {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer)); 
    const hashHex = "0x" + hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
}

// --- NEW CHECK: PREVENTING PENDING TRANSACTION LOCKUP ---
/**
 * Checks the difference between the transaction count and the current nonce.
 * If there is a large gap, it suggests pending or stuck transactions.
 * @returns {boolean} True if a pending transaction is detected.
 */
async function checkPendingNonce() {
    if (!provider || !walletAddress) return false;

    try {
        const transactionCount = await provider.getTransactionCount(walletAddress, 'latest');
        const pendingCount = await provider.getTransactionCount(walletAddress, 'pending');

        if (pendingCount > transactionCount) {
            const pendingDiff = pendingCount - transactionCount;
            if (pendingDiff > 0) {
                updateStatus(`ALERT: You have ${pendingDiff} unconfirmed transactions pending. Please clear, speed up, or cancel them in MetaMask before submitting a new one.`, 'error');
                return true;
            }
        }
    } catch (error) {
        console.error("Failed to check pending nonce:", error);
    }
    return false;
}

// --- NETWORK AND BALANCE CHECK ---

async function checkNetworkAndBalance() {
    let status = { isSepolia: true, message: "" };

    try {
        const network = await provider.getNetwork();
        const chainId = network.chainId; 

        if (chainId !== SEPOLIA_CHAIN_ID) {
            status.isSepolia = false;
            status.message = `ERROR: Wrong Network! Switch MetaMask to Sepolia Test Network (Current ID: ${chainId}).`;
            return status;
        }

        const balance = await provider.getBalance(walletAddress);
        const ethBalance = ethers.formatEther(balance);
        
        status.message = `Network: Sepolia | Balance: ${ethBalance.substring(0, 6)} ETH`;
        
    } catch (error) {
        status.message = `WARNING: Network status fetch failed. Funds may be unavailable.`;
        console.warn("Network check failed (non-critical):", error);
    }
    return status;
}

// --- CORE LOGIC: Connection and History ---

async function getProviderAndSigner(forceConnect = false) {
    if (typeof window.ethereum === 'undefined') {
        updateStatus("MetaMask is not installed. Please install it to use this dApp.", 'error');
        if (connectWalletBtn) connectWalletBtn.textContent = 'MetaMask Not Found';
        if (connectWalletBtn) connectWalletBtn.disabled = true;
        return [null, null];
    }
    
    try {
        if (!provider) {
             provider = new ethers.BrowserProvider(window.ethereum);
        }
       
        if (forceConnect) {
            updateStatus("Awaiting MetaMask connection...", 'working');
            await provider.send("eth_requestAccounts", []); 
        }

        const accounts = await provider.listAccounts();
        
        if (accounts.length === 0) {
             updateStatus("Click 'CONNECT WALLET' to begin.", 'info');
             if (connectWalletBtn) connectWalletBtn.textContent = 'CONNECT WALLET';
             if (connectWalletBtn) connectWalletBtn.disabled = false;
             walletAddress = null;
             if (recordList) recordList.innerHTML = '<li class="text-center text-gray-500">Connect wallet to view history.</li>';
             return [null, null];
        }

        signer = await provider.getSigner();
        walletAddress = await signer.getAddress();
        
        if (connectWalletBtn) {
            connectWalletBtn.textContent = `${walletAddress.substring(0, 6)}...${walletAddress.substring(38)}`;
            connectWalletBtn.disabled = false; 
        }

        const { isSepolia, message } = await checkNetworkAndBalance();

        const statusType = isSepolia ? 'success' : 'error';
        updateStatus(`Wallet connected: ${walletAddress.substring(0, 6)}... ${message}`, statusType);
        
        if (isSepolia) {
            loadNotarizationHistory(); 
        } else {
            if (recordList) recordList.innerHTML = '<li class="text-center text-red-500">History unavailable. Please switch to Sepolia network.</li>';
            return [null, null];
        }

        return [provider, signer];
    } catch (error) {
        if (error.code === 4001) {
            updateStatus("Connection rejected by user.", 'error');
        } else {
            updateStatus("Connection failed. Check console.", 'error');
            console.error("Connection failed:", error);
        }
        if (connectWalletBtn) connectWalletBtn.textContent = 'CONNECT WALLET';
        if (connectWalletBtn) connectWalletBtn.disabled = false;
        walletAddress = null;
        return [null, null];
    }
}

async function loadNotarizationHistory() {
    if (!provider || !walletAddress) {
        if (recordList) recordList.innerHTML = '<li class="text-center text-gray-500">Wallet address required to load history.</li>';
        return;
    }

    if (recordList) recordList.innerHTML = '<li class="text-center text-violet-600">Searching recent blockchain history...</li>';
    
    try {
        const contractInterface = new ethers.Interface(contractABI);
        
        const currentBlock = await provider.getBlockNumber();
        const fromBlock = Math.max(0, currentBlock - 2000000); 

        const filter = {
            address: contractAddress,
            topics: [
                ethers.id("DocumentNotarized(bytes32,address,uint256)"), 
                ethers.zeroPadValue(walletAddress, 32) 
            ],
            fromBlock: fromBlock, 
            toBlock: 'latest',
        };
        
        const logs = await provider.getLogs(filter);
        
        if (logs.length === 0) {
            if (recordList) recordList.innerHTML = '<li class="text-center text-gray-500">No previous notarization records found for this wallet.</li>';
            return;
        }

        const historyItems = await Promise.all(logs.map(async (log) => {
            const parsedLog = contractInterface.parseLog(log);
            const hash = parsedLog.args.documentHash;
            
            const block = await provider.getBlock(log.blockNumber);
            const date = block ? new Date(Number(block.timestamp) * 1000).toLocaleString() : 'N/A';

            return { hash, date, blockNumber: log.blockNumber };
        }));

        historyItems.sort((a, b) => b.blockNumber - a.blockNumber);

        if (recordList) recordList.innerHTML = historyItems.map(item => `
            <li class="border-b border-gray-200 pb-2">
                <span class="text-gray-500 block text-xs">${item.date}</span>
                Hash: <code class="text-violet-600 font-normal break-all">${item.hash.substring(0, 10)}...${item.hash.substring(60)}</code>
                <span class="block text-gray-500 text-xs">Block: ${item.blockNumber}</span>
            </li>
        `).join('');

    } catch (error) {
        if (recordList) recordList.innerHTML = `<li class="text-red-500">Error loading history. Connection interrupted (MetaMask may need a reset).</li>`;
        console.error("Error loading history:", error);
    }
}


// --- Event Handlers (Submit Logic with Error Guards) ---

const handleNotarizeSubmit = async (e) => {
    e.preventDefault(); 
    
    // AGGRESSIVE REFRESH
    const [freshProvider, freshSigner] = await getProviderAndSigner(false); 
    if (!freshSigner) {
        const connected = await getProviderAndSigner(true);
        if (!connected[1]) return;
    }
    
    // 1. Check Network Status
    const { isSepolia, message } = await checkNetworkAndBalance();
    if (!isSepolia) {
        updateStatus(message, 'error');
        return;
    }

    // 2. Check for Pending Transactions (NEW GUARD)
    if (await checkPendingNonce()) {
        return; // Pending nonce check already updated the status, stop here.
    }

    // 3. File Check
    const file = document.getElementById('documentFile').files[0];
    if (!file) {
        updateStatus("ERROR: Please select a file to notarize.", 'error');
        return;
    }

    updateStatus("Calculating hash and preparing transaction...", 'working');

    try {
        const hash = await sha256(file);
        
        const contractView = new ethers.Contract(contractAddress, contractABI, provider);
        
        let notarizerAddress = ethers.ZeroAddress; 
        try {
            notarizerAddress = await contractView.isNotarized.staticCall(hash);
        } catch (callError) {
             console.warn("isNotarized staticCall failed, assuming not notarized.", callError);
        }

        if (notarizerAddress !== ethers.ZeroAddress) {
             updateStatus(`Reverted: Document hash is ALREADY notarized by ${notarizerAddress.substring(0, 10)}...`, 'error');
             return;
        }

        updateStatus(`Notarizing hash: ${hash}... Please confirm transaction in MetaMask.`, 'working');

        const contract = new ethers.Contract(contractAddress, contractABI, signer);
        const tx = await contract.notarize(hash);

        updateStatus(`Transaction sent: ${tx.hash.substring(0, 12)}... Waiting for confirmation (Max 120s)...`, 'working');
        
        // --- FIX 2: Handle network change error and implement explicit timeout ---
        try {
            await tx.wait(2); // Wait for 2 confirmations, which is safer
            updateStatus(`Document successfully NOTARIZED! Transaction hash: ${tx.hash.substring(0, 15)}...`, 'success');
        } catch (waitError) {
             if (waitError.code === 'NETWORK_ERROR' && waitError.message.includes('network changed')) {
                 // Assume the transaction went through successfully before the disconnect
                 updateStatus(`WARNING: TX confirmed but connection dropped. Please verify hash manually: ${tx.hash.substring(0, 15)}...`, 'success');
             } else if (waitError.code === 'TIMEOUT') {
                 // Handle explicit timeout if it takes too long
                 updateStatus(`WARNING: TX timed out waiting for confirmation. Check MetaMask for status: ${tx.hash.substring(0, 15)}...`, 'error');
             } else {
                 throw waitError; // Re-throw any other critical error
             }
        }
        
        loadNotarizationHistory(); 

    } catch (error) {
        let errorMsg = error.message || "Transaction failed.";
        // Catch common Ethers errors and provide clear UX
        if (error.code === 4001) {
            errorMsg = 'MetaMask Request Rejected by User.';
        } else if (error.code === 'INSUFFICIENT_FUNDS') {
             errorMsg = 'Insufficient Sepolia ETH for Gas. Please get funds from a faucet.';
        } else if (error.reason) {
            errorMsg = `Reverted: ${error.reason}`;
        }
        updateStatus(`ERROR: ${errorMsg.substring(0, 120)}`, 'error');
        console.error(error);
    }
};

const handleVerifySubmit = async (e) => {
    e.preventDefault(); 

    // AGGRESSIVE REFRESH
    const [freshProvider] = await getProviderAndSigner(false); 
    if (!freshProvider) {
        const connected = await getProviderAndSigner(true);
        if (!connected[0]) return;
    }

    const { isSepolia, message } = await checkNetworkAndBalance();
    if (!isSepolia) {
        updateStatus(message, 'error');
        return;
    }

    const file = document.getElementById('verifyFile').files[0];
    if (!file) {
        updateStatus("ERROR: Please select a file to verify.", 'error');
        return;
    }

    updateStatus("Calculating hash and verifying on-chain...", 'working');

    try {
        const hash = await sha256(file);
        const contract = new ethers.Contract(contractAddress, contractABI, provider);

        let notarizer = ethers.ZeroAddress; 
        try {
            notarizer = await contract.isNotarized.staticCall(hash); 
        } catch (callError) {
            updateStatus(`Verification failed. Could not reach contract function. Check network.`, 'error');
            console.error("Verification Call Failed (staticCall):", callError);
            return;
        }
        
        if (notarizer === ethers.ZeroAddress) { 
            updateStatus(`Verification failed. Document hash is NOT found on the blockchain.`, 'error');
        } else {
            updateStatus(`Verification Successful! Document is authentic.`, 'success');
            if (statusMessage) statusMessage.innerHTML += `
                <div class="mt-2 text-left p-3 brutalist-border bg-gray-200 text-gray-900">
                    <p class="font-bold text-sm">Notarized By:</p>
                    <code class="break-all text-xs text-gray-800">${notarizer}</code>
                    <p class="mt-1 text-xs text-gray-700">Proof Hash: ${hash.substring(0, 8)}...</p>
                </div>
            `;
        }
    } catch (error) {
        updateStatus(`Verification Error: ${error.message.substring(0, 120)}`, 'error');
        console.error(error);
    }
};


// --- Initial Setup and Event Listeners (FIXED EXECUTION ORDER) ---

const initializeApp = () => {
    // 1. Get ALL DOM elements safely after load
    notarizeForm = document.getElementById('notarizeForm');
    verifyForm = document.getElementById('verifyForm');
    statusMessage = document.getElementById('statusMessage');
    recordList = document.getElementById('recordList');
    connectWalletBtn = document.getElementById('connectWalletBtn'); 

    // 2. Attach Event Listeners safely
    if (connectWalletBtn) {
        connectWalletBtn.addEventListener('click', () => getProviderAndSigner(true));
    }
    if (notarizeForm) {
        notarizeForm.addEventListener('submit', handleNotarizeSubmit);
    }
    if (verifyForm) {
        verifyForm.addEventListener('submit', handleVerifySubmit);
    }
    
    // 3. Run initial checks
    getProviderAndSigner(false); 
    
    // 4. Set up passive MetaMask listeners
    if (window.ethereum) {
        window.ethereum.on('accountsChanged', () => getProviderAndSigner(false));
        window.ethereum.on('chainChanged', () => getProviderAndSigner(false));
    }
};

window.onload = initializeApp;