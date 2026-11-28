import { randomInt } from 'crypto';
export class GenerateCodeEmail {
  static generateCode(): number { return randomInt(100000, 1000000); }
}
