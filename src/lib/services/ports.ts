import type * as domain from '#lib/domain'

export interface IRepository<T> {
	get(id: string): T | undefined
	save(entity: T): void
}

export interface IReaderRepository {
	get(id: string): domain.Reader | undefined
	save(reader: domain.Reader): void
}

export interface IDictionaryRepository {
	get(language: domain.Language): domain.Dictionary | undefined
}

export interface IUnitOfWork {
	readers: IReaderRepository
	dictionaries: IDictionaryRepository
	execute<T>(work: (uow: IUnitOfWork) => Promise<T>): Promise<T>
}
