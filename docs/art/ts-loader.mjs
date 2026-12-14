// Lets Node import the mod's TypeScript with extensionless paths ('./roles' → './roles.ts').
export async function resolve(specifier, context, next) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
    for (const ext of ['.ts', '.tsx', '/index.ts']) {
      try {
        return await next(specifier + ext, context)
      } catch {}
    }
  }
  return next(specifier, context)
}
