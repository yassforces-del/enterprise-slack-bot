import { LRUCache } from '../src/utils/LRUcache';

describe('LRUCache', () => {
  

  beforeEach(()=>{
    jest.clearAllMocks();
  }); 
  describe('test constructor',()=>{
   it('constructor — max valide', () => {
    expect(() => new LRUCache<string>(3)).not.toThrow();
  });
  it('constructor — max valide', () => {
    expect(() => new LRUCache<string>()).not.toThrow();
  });


  it('constructor — lève une erreur si max est 0', () => {
    expect(() => new LRUCache<string>(0)).toThrow('max must be > 0');
  });
  it('constructor — lève une erreur si max est -1', () => {
    expect(() => new LRUCache<string>(-1)).toThrow('max must be > 0')
  });
});
 test('invalid key',()=>{
  const lru = new LRUCache<string>(3);
  expect(lru.get('')).toBeUndefined();
 });
 test('delete existed value', ()=>{
    const lru = new LRUCache<string>(2);
    lru.set('a','A');  // cache a,
    lru.set('b','B');//cache  a,b
    lru.get('a');        // ← important !

    lru.set('c','C'); //  cacha  a,c 
    expect(lru.get('a')).toBe('A');
    expect(lru.get('b')).toBeUndefined();
    expect(lru.get('c')).toBe('C');
 });
 it('ajoute ou  met a jour la cle', ()=>{
      const lru = new LRUCache<string>(2);

    lru.set('a','A');  // cache a,
    lru.set('b','B');//cache  a,b
    lru.set('a','H');
    expect(lru.get('a')).toBe('H');
 });
 it('cache plein', ()=>{
   const lru = new LRUCache<string>(2);

    lru.set('a','A');  // cache a,
    lru.set('b','B');//cache  a,b
    lru.set('c','C');
    expect(lru.get('a')).toBeUndefined();
    expect(lru.get('b')).toBe('B')


 });
 it('insertion normal',()=>{
    const lru = new LRUCache<string>(2);

   lru.set('a','A');  // cache a,
    lru.set('b','B');//cache  a,b
    expect(lru.get('a')).toBe('A');
    expect(lru.get('b')).toBe('B')});

  // 🔹 méthode pour visualiser le cache
  test('visualiser le cache', ()=>{
        const lru = new LRUCache<string>(2);
        
        const spy =jest.spyOn(console,'log').mockImplementation();
        lru.set('a','A')
        lru.printCache();
        expect(spy).toHaveBeenCalledWith('Cache actuel :');
        expect(spy).toHaveBeenCalledWith('  a =>','A' );
        expect(spy).toHaveBeenCalledWith('----------');
        spy.mockRestore();
      });
  });


  







       

  
    


    

