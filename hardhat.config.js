
require("@nomicfoundation/hardhat-ethers");
require('@nomicfoundation/hardhat-toolbox');
require('@openzeppelin/hardhat-upgrades');

module.exports = {
  solidity: {
    compilers: [
      { version: "0.8.28", settings: { optimizer: { enabled: true, runs: 200 } } },
      { version: "0.8.17", settings: { optimizer: { enabled: true, runs: 200 } } },
      { version: "0.4.24", settings: { optimizer: { enabled: true, runs: 200 } } }
    ]
  },
  networks: {
    hardhat: {
        allowUnlimitedContractSize: true,
    }
  },
  paths: {
    sources: "./paxos-token-contracts/contracts",
    tests: "./paxos-token-contracts/test",
    cache: "./cache",
    artifacts: "./artifacts"
  },
};
