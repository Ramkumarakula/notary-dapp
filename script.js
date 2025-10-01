const contractAddress = "0xd184b5eA12FD46e847CdDa76bbAeF1299977386D"; // REPLACE WITH YOUR DEPLOYED ADDRESS
const contractABI = [{"anonymous":false,"inputs":[{"indexed":true,"internalType":"bytes32","name":"documentHash","type":"bytes32"},{"indexed":true,"internalType":"address","name":"owner","type":"address"},{"indexed":false,"internalType":"uint256","name":"timestamp","type":"uint256"}],"name":"DocumentNotarized","type":"event"},{"inputs":[{"internalType":"bytes32","name":"_documentHash","type":"bytes32"}],"name":"isNotarized","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"bytes32","name":"_documentHash","type":"bytes32"}],"name":"notarize","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"bytes32","name":"","type":"bytes32"}],"name":"notarizedDocuments","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"}]

// DOM Elements
const notarizeForm = document.getElementById('notarizeForm');
const verifyForm = document.getElementById('verifyForm');
const statusMessage = document.getElementById('statusMessage');

/**
 * Gets the Ethers v6 BrowserProvider instance.
 */
async function getProvider() {
    if (typeof window.ethereum !== 'undefined') {
        try {
            // Ethers.js v6 syntax for a browser-based provider
            const provider = new ethers.BrowserProvider(window.ethereum);
            
            // Request accounts authorization (MetaMask popup)
            await provider.send("eth_requestAccounts", []);

            return provider;
        } catch (error) {
             console.error("Connection failed:", error);
             statusMessage.textContent = "Connection to wallet failed. Check console for details.";
             return null;
        }
    } else {
        statusMessage.textContent = "MetaMask is not installed. Please install it to use this dApp.";
        return null;
    }
}

/**
 * Calculates the SHA-256 hash of a file.
 * @param {File} file The file object from the input.
 * @returns {string} The document hash prefixed with '0x' for Solidity compatibility.
 */
async function sha256(file) {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    // FIX: Changed Uint8-Array to Uint8Array 
    const hashArray = Array.from(new Uint8Array(hashBuffer)); 
    // Convert array of bytes to a hexadecimal string prefixed with '0x'
    const hashHex = "0x" + hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
}

// Handle notarization (Write function)
notarizeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const provider = await getProvider();
    if (!provider) return;

    const file = document.getElementById('documentFile').files[0];
    if (!file) {
        statusMessage.textContent = "Please select a file to notarize.";
        return;
    }

    try {
        // Ethers.js v6 syntax for getting the signer
        const signer = await provider.getSigner();
        // Ethers.js v6 syntax for creating a contract instance using the Signer
        const contract = new ethers.Contract(contractAddress, contractABI, signer);

        statusMessage.textContent = "Calculating hash...";
        const hash = await sha256(file);
        statusMessage.textContent = `Notarizing with hash: ${hash}... Please confirm transaction in MetaMask.`;

        const tx = await contract.notarize(hash);
        statusMessage.textContent = "Transaction sent. Waiting for confirmation...";
        await tx.wait();
        statusMessage.textContent = `Document successfully notarized! Transaction hash: ${tx.hash}`;
    } catch (error) {
        statusMessage.textContent = `Error: ${error.message.substring(0, 150)}... Check console for full error.`;
        console.error(error);
    }
});

// Handle verification (Read function)
verifyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const provider = await getProvider();
    if (!provider) return;
    
    // Contract instance using the Provider (for view functions, no signer needed)
    const contract = new ethers.Contract(contractAddress, contractABI, provider);

    const file = document.getElementById('verifyFile').files[0];
    if (!file) {
        statusMessage.textContent = "Please select a file to verify.";
        return;
    }

    try {
        statusMessage.textContent = "Calculating hash...";
        const hash = await sha256(file);
        statusMessage.textContent = `Verifying hash: ${hash}...`;

        // The isNotarized function returns the notarizer address (or AddressZero if not notarized)
        const notarizer = await contract.isNotarized(hash);
        
        // Ethers v6: AddressZero is now accessed via ethers.ZeroAddress
        if (notarizer === ethers.ZeroAddress) { 
            statusMessage.textContent = `Verification failed. Document has NOT been notarized.`;
        } else {
            statusMessage.textContent = `Verification successful! Notarized by: ${notarizer} (on-chain).`;
        }
    } catch (error) {
        statusMessage.textContent = `Error: ${error.message.substring(0, 150)}... Check console for full error.`;
        console.error(error);
    }
});