📜 README: Decentralized Notary Service dApp
1. Project Overview
This section serves as the main introduction to your application.

Title: Decentralized Notary Service (D-Notary)

Objective: A proof-of-concept Web3 application built on the Sepolia Test Network. Its purpose is to provide a public, immutable, and transparent method for proving the existence and integrity of digital documents by storing their cryptographic fingerprints (SHA-256 hashes) on a smart contract.

Core Benefit: Eliminates reliance on centralized third parties for document validation by using the Ethereum blockchain as a trustless, global notary.

2. Features
Document Notarization: Calculates a document's SHA-256 hash and permanently records it on the blockchain, tied to a transaction timestamp.

Immutable Proof: Creates a permanent, unchangeable record that can be audited by anyone.

Global Verification: Allows any user worldwide to instantly verify the integrity of a file against the on-chain record by re-hashing the document.

Secure Hashing: Uses the browser's native Web Cryptography API (crypto.subtle) for highly reliable and fast SHA-256 generation.

Modern Web3 Stack: Built with Ethers.js v6 for robust wallet (MetaMask) integration.

3. Technology Stack
Smart Contract (Backend): Solidity (v0.8.x), deployed on Sepolia Test Network.

Frontend (UI): HTML5, CSS3, and Vanilla JavaScript.

Web3 Library: Ethers.js (v6.x) for connecting the browser to the smart contract functions (notarize, isNotarized).

Deployment: Served locally using the Node.js http-server.

4. Setup and Installation
These steps ensure anyone can run your fully finalized and working code.

Clone the Repository:

Bash

git clone [YOUR_GITHUB_REPO_URL]
cd notary-dapp
Install Local Server: You need Node.js and the http-server package installed globally.

Bash

npm install -g http-server
Install MetaMask: Ensure the MetaMask browser extension is installed and configured to the Sepolia Test Network.

Critical Step: Local File Resilience
To avoid the network issues (DNS failure) encountered during development, the project loads the Ethers library locally. Ensure the file ethers.umd.min.js is present in your project root.

5. Running the Application
Start the Local Server:

Bash

http-server
Access the DApp: Open your browser to the local address provided (e.g., http://127.0.0.1:8080).

6. Usage and Verification
To Notarize: Select a file and click "Notarize." MetaMask will prompt you for authorization and gas fees to submit the document hash (bytes32) to the contract.

To Verify: Select the exact same file. The dApp will read the on-chain record and confirm the original notarizer address and validity.

7. Contract Details
Deployed Network: Sepolia Test Network

Contract Address: 0xd184b5eA12FD46eA47CdDa76bbAeF1299977386D (Your live contract address)