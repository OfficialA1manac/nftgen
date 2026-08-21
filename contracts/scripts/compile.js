#!/usr/bin/env node
import { compile, BUILD_DIR } from '../src/compile.js';

const { artifact, warnings } = await compile();
console.log(`compiled ${artifact.contractName} with ${artifact.compilerVersion}`);
console.log(`  warnings:  ${warnings}`);
console.log(`  bytecode:  ${(artifact.bytecode.length / 2 - 1).toLocaleString()} bytes`);
console.log(`  abi items: ${artifact.abi.length}`);
console.log(`  artefacts: ${BUILD_DIR}`);
