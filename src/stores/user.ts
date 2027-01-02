import type { FirebaseError } from "@firebase/util";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  updateProfile,
  type User,
  type UserCredential,
} from "firebase/auth";
import { defineStore } from "pinia";
import { ref } from "vue";
import { useRouter } from "vue-router";

export const useUserStore = defineStore("user", () => {
  const router = useRouter();
  const auth = getAuth();

  const user = ref<User | null>(null);

  const authSettled = ref(false);

  // While someone signs up, their user exists before their name is saved.
  let signingUp = false;

  onAuthStateChanged(auth, (newUser) => {
    if (!signingUp) {
      setUser(newUser);
    }
  });

  function setUser(newUser: User | null) {
    user.value = newUser;
    if (newUser) {
      if (router.currentRoute.value.query.redirect) {
        router.replace(router.currentRoute.value.query.redirect as string);
      } else {
        router.replace({ name: "home" });
      }
    } else {
      if (router.currentRoute.value.meta.requiresAuth === true) {
        router.push({
          name: "login-anonymous",
          query: router.currentRoute.value.query,
        });
      }
    }
    authSettled.value = true;
  }

  // Creates a user and saves their name before the rest of the app knows about
  // them: saving it later isn't noticed, and they could join a game without it.
  async function createNamedUser(
    name: string,
    createUser: () => Promise<UserCredential>,
  ) {
    signingUp = true;
    try {
      const userCredential = await createUser();
      await updateProfile(userCredential.user, { displayName: name });
    } finally {
      signingUp = false;
      if (auth.currentUser) {
        setUser(auth.currentUser);
      }
    }
  }

  async function signIn(
    email: string,
    password: string,
  ): Promise<null | FirebaseError> {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      return null;
    } catch (error: unknown) {
      return error as FirebaseError | null;
    }
  }

  async function signUp(
    name: string,
    email: string,
    password: string,
  ): Promise<null | FirebaseError> {
    try {
      await createNamedUser(name, () =>
        createUserWithEmailAndPassword(auth, email, password),
      );
      return null;
    } catch (error: unknown) {
      return error as FirebaseError | null;
    }
  }

  async function anonymousSignIn(name: string) {
    try {
      await createNamedUser(name, () => signInAnonymously(auth));
      return null;
    } catch (error: unknown) {
      return error as FirebaseError | null;
    }
  }

  function logout() {
    auth.signOut();
  }
  return { user, logout, signIn, signUp, anonymousSignIn, authSettled };
});
