"""Who speaks with what: a blend of the ten voices of the model, r (size of the throat: pitch and formants together), v (pace) and what is done to it afterwards."""
V = {
 'maren': dict(mix={'F4': .65, 'F1': .35}, r=.985, v=1.12), 'oria': dict(mix={'F1': .55, 'F5': .45}, r=.935, v=1.06), 'berta': dict(mix={'F5': .75, 'F1': .25}, r=.965, v=.95, old=1),
 'ysolde': dict(mix={'F3': .5, 'F4': .5}, r=.945, v=1.1), 'tello': dict(mix={'F2': .65, 'M1': .35}, r=1.03, v=1.15), 'ena': dict(mix={'F2': .8, 'F5': .2}, r=1.17, v=1.0, air=.12),
 'corvo': dict(mix={'M1': .7, 'M3': .3}, r=.97, v=1.1), 'hroald': dict(mix={'M2': .7, 'M5': .3}, r=.945, v=1.02), 'aldric': dict(mix={'M5': .5, 'M2': .5}, r=.92, v=.95),
 'bestia': dict(mix={'M3': .6, 'M2': .4}, r=.86, v=.98, beast='bestia'), 'lobo': dict(mix={'M2': .8, 'M3': .2}, r=.84, v=.98, beast='lobo'), 'oso': dict(mix={'M5': .5, 'M2': .5}, r=.78, v=.92, beast='oso'),
 'cuervo': dict(mix={'M1': .6, 'M4': .4}, r=1.06, v=1.08, beast='cuervo'), 'ciervo': dict(mix={'M5': .5, 'F5': .5}, r=.95, v=.95, beast='ciervo'),
 'guardian': dict(mix={'M3': .8, 'M4': .2}, r=.97, v=1.1), 'berserker': dict(mix={'M2': .75, 'M1': .25}, r=.9, v=1.06), 'arcanist': dict(mix={'M4': .75, 'M1': .25}, r=1.0, v=1.08),
 # people of the island: families a neighbour belongs to
 'hA': dict(mix={'M1': .6, 'M4': .4}, r=.985, v=1.12), 'hB': dict(mix={'M3': .7, 'M5': .3}, r=.95, v=1.1), 'hC': dict(mix={'M5': .6, 'M1': .4}, r=1.03, v=1.12),
 'mA': dict(mix={'F1': .7, 'F2': .3}, r=.99, v=1.12), 'mB': dict(mix={'F4': .5, 'F5': .5}, r=.955, v=1.1), 'mC': dict(mix={'F2': .5, 'F4': .5}, r=1.0, v=1.15),
 'vH': dict(mix={'M4': .5, 'M5': .5}, r=1.0, v=.95, old=1), 'vM': dict(mix={'F5': .5, 'F1': .5}, r=.975, v=.95, old=1), 'nO': dict(mix={'F2': .7, 'F4': .3}, r=1.2, v=1.12), 'nA': dict(mix={'F1': .5, 'F2': .5}, r=1.25, v=1.1),
 'sA': dict(mix={'M2': .8, 'M3': .2}, r=.9, v=1.08, helm=1), 'sB': dict(mix={'M3': .6, 'M1': .4}, r=.93, v=1.12, helm=1), 'sC': dict(mix={'M5': .5, 'M2': .5}, r=.96, v=1.08, helm=1),
}
# how much of each mood: pace, throat, and what the blend leans towards (women, men) and how far
MOOD = {None: (1, 1, None, None, 0), 'warm': (.96, .995, 'F5', 'M5', .2), 'bright': (1.05, 1.015, 'F2', 'M1', .3), 'low': (.94, .985, 'F5', 'M5', .3), 'sad': (.89, .98, 'F5', 'M5', .4), 'tired': (.9, .985, 'F5', 'M4', .3), 'urgent': (1.14, 1.02, 'F4', 'M1', .25), 'dry': (1.02, .995, 'F1', 'M3', .2), 'stern': (.96, .985, 'F3', 'M3', .25)}
# names the model would read the English way
SAY = [('Ysolde', 'Isolde'), ('Hroald', 'Roald'), ('Brann', 'Bran'), ('Aldric', 'Áldric')]
