declare module '*.css' {}
declare module '*?worker&inline' {
  const WorkerConstructor: new (options?: WorkerOptions) => Worker
  export default WorkerConstructor
}
declare module '*.css?raw' {
  const css: string
  export default css
}
