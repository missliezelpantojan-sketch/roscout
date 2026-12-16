import "server-only";
import { hash, verify, type Options } from "@node-rs/argon2";

const passwordHashOptions: Options = {
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 2,
  outputLen: 32,
  algorithm: 2
};

export function hashPassword(password: string): Promise<string> {
  return hash(password, passwordHashOptions);
}

export function verifyPassword(input: { password: string; hash: string }): Promise<boolean> {
  return verify(input.hash, input.password, passwordHashOptions);
}
