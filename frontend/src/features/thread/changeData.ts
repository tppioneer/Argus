export const diffs = [
  {
    name: 'login-form.tsx',
    path: 'src/components',
    start: 14,
    patch: ` export function LoginForm() {
-  const go = () => signIn('google')
+  type Provider =
+    | 'google'
+    | 'github'
+  const login = (id: Provider) =>
+    () => signIn(id)
   return (
-    <Button onClick={go}>
-      <Google /> 使用 Google 登录
-    </Button>
+    <div className="grid gap-3">
+      <Button
+        onClick={login('google')}
+      >
+        <Google /> 使用 Google 登录
+      </Button>
+
+      <Button
+        onClick={login('github')}
+      >
+        <GitHub /> 使用 GitHub 登录
+      </Button>
+    </div>
   )
 }`,
  },
  {
    name: 'auth.ts',
    path: 'src/lib',
    start: 2,
    patch: ` import Google from
   'next-auth/providers/google'
+import GitHub from
+  'next-auth/providers/github'
+
+const google = Google({
+  clientId: process.env.GOOGLE_ID!,
+  clientSecret:
+    process.env.GOOGLE_SECRET!,
+})
+
+const github = GitHub({
+  clientId: process.env.GITHUB_ID!,
+  clientSecret:
+    process.env.GITHUB_SECRET!,
+})
\x20
 export const options = {
-  providers: [Google({
-    clientId: process.env.GOOGLE_ID!,
-    clientSecret: googleSecret,
-  })],
+  providers: [google, github],
+  pages: { signIn: '/login' },
 }`,
  },
  {
    name: '.env.example',
    path: '',
    start: 5,
    patch: ` GOOGLE_ID=
 GOOGLE_SECRET=
+
+# GitHub OAuth
+# Register a new OAuth app in
+# GitHub → Developer settings.
+# Callback path
+# /api/auth/callback/github
+GITHUB_ID=
+GITHUB_SECRET=`,
  },
]

export const patches = diffs.map(({ start, patch }) => {
  let oldNo = start
  let newNo = start
  return patch.split('\n').map((line) => {
    const sign = line[0]
    const number = sign === '-' ? oldNo : newNo
    if (sign !== '-') newNo++
    if (sign !== '+') oldNo++
    return { sign, number, code: line.slice(1) }
  })
})

export const files = diffs.map(({ name }, i) => ({
  name,
  add: patches[i].filter((line) => line.sign === '+').length,
  del: patches[i].filter((line) => line.sign === '-').length,
}))
