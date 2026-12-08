"""Menambahkan folder security/ ke sys.path agar modul toolkit dapat diimpor pytest."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
