-- Flotte : code pour rejoindre l'entreprise d'un patron
alter table companies add column join_code text unique;
