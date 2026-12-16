export interface IRepository<T> {
	get(id: string): T | undefined
	save(entity: T): void
}
