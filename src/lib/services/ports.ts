import type * as domain from '#lib/domain'

export interface IReaderRepository {
	get(id: string): domain.Reader | undefined
	save(reader: domain.Reader): void
}

export type DictionaryLoadStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface IDictionaryRepository {
	get(language: domain.Language): domain.Dictionary | undefined
	ensureLoaded(language: domain.Language): Promise<void>
	getStatus(language: domain.Language): DictionaryLoadStatus
	subscribe(listener: () => void): () => void
}

export interface IUnitOfWork {
	readers: IReaderRepository
	execute<T>(work: (uow: IUnitOfWork) => Promise<T>): Promise<T>
}
