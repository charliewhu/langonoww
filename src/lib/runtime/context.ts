import { createContext } from 'svelte'
import type { IUnitOfWork } from '#lib/services'

const [getUowContext, setUowContext] = createContext<IUnitOfWork>()

export function setUow(uow: IUnitOfWork) {
	setUowContext(uow)
}

export function getUow() {
	return getUowContext()
}
